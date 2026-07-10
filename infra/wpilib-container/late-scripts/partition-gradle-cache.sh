#!/usr/bin/env bash
# Vercel Container Registry (VCR) rejects any single compressed image layer over
# 500 MB (docs/container-registry limits). The warmed ~/.gradle cache this image
# bakes in is ~1.3 GB uncompressed in one Docker layer if left alone — comfortably
# over the limit even compressed. This script runs at image-build time (after
# warm-cache.sh) and repacks ~/.gradle into N "partition" directories, each capped
# well under the 500 MB limit BY UNCOMPRESSED SIZE — since gzip/zstd never expand
# real data, an uncompressed-size cap is a hard guarantee on the compressed size
# too, without having to model either codec's ratio.
#
# The cap is deliberately much smaller than the 500 MB VCR ceiling (not just under
# it): pushing from a network with intermittent mid-transfer connection resets
# (see infra/wpilib-container/README.md and CLAUDE.md's note on the flaky
# international proxy) means every single-blob upload is a chance to lose all
# progress on that blob and start over — smaller, faster individual uploads finish
# inside one reliable connection window far more often than one that takes minutes.
#
# Recurses into a directory only when it exceeds the cap, so most of the tree
# (individual Gradle module/version dirs, transform-output dirs, etc.) is kept as
# one atomic move even though the split is name-agnostic and doesn't hardcode any
# hash-named directory (those hashes are Gradle-internal and not stable to pin in
# a Dockerfile). Bins are filled first-fit-decreasing so the split stays close to
# balanced across whatever the current dependency set actually contains.
#
# The Dockerfile's runtime stage COPYs a FIXED number of partition dirs
# (part-1..part-$NUM_BINS) back onto /home/coder/.gradle, each as its own image
# layer. Bump NUM_BINS here (and in the Dockerfile) if a future dependency bump
# makes one bin exceed the cap again.
set -euo pipefail

GRADLE_HOME="${GRADLE_HOME_DIR:-/home/coder/.gradle}"
OUT="${PARTITION_DIR:-/home/coder/gradle-partitions}"
CAP_BYTES=$((64 * 1024 * 1024)) # 64 MiB per unit/bin — small enough to reliably finish one upload over a flaky link
NUM_BINS=32

rm -rf "$OUT"
mkdir -p "$OUT"
for i in $(seq 1 "$NUM_BINS"); do mkdir -p "$OUT/part-$i"; done

UNITS_FILE="$(mktemp)"
trap 'rm -f "$UNITS_FILE"' EXIT

# Marker suffix for byte-split fragments of a single oversized file (e.g. a >64 MiB
# native .so pulled in as one opaque blob by a Gradle artifact transform — directory
# recursion can't shrink that, since it's already a single file). entrypoint.sh
# reassembles any "$SPLIT_MARKER" fragment set back into the original file at
# container startup, before code-server/Gradle ever look for it.
SPLIT_MARKER=".gscsplit"

# Recursively decompose $1 into units no larger than $CAP_BYTES, appending
# "<size>\t<path>" lines to $UNITS_FILE. A single file over the cap is byte-split
# into $SPLIT_MARKER fragments (each a normal unit from here on); directories
# recurse into their children.
decompose() {
  local path="$1"
  local size
  size=$(du -sb "$path" 2>/dev/null | cut -f1)
  [ -z "$size" ] && return 0

  if [ "$size" -le "$CAP_BYTES" ]; then
    printf '%s\t%s\n' "$size" "$path" >> "$UNITS_FILE"
    return 0
  fi

  if [ ! -d "$path" ]; then
    # Oversized single file: byte-split into fixed-size fragments named
    # "<basename>.gscsplit.aa", "...ab", ... (same convention `cat` + `split`
    # naturally produce), then drop the original so only fragments remain.
    split -b "$CAP_BYTES" -d -a 3 --additional-suffix="$SPLIT_MARKER" "$path" "$path."
    rm -f "$path"
    local frag
    for frag in "$path".*"$SPLIT_MARKER"; do
      [ -e "$frag" ] || continue
      decompose "$frag"
    done
    return 0
  fi

  local child had_child=0
  for child in "$path"/* "$path"/.[!.]*; do
    [ -e "$child" ] || continue
    had_child=1
    decompose "$child"
  done
  if [ "$had_child" = 0 ]; then
    printf '%s\t%s\n' "$size" "$path" >> "$UNITS_FILE"
  fi
}

if [ -d "$GRADLE_HOME" ]; then
  for top in "$GRADLE_HOME"/* "$GRADLE_HOME"/.[!.]*; do
    [ -e "$top" ] || continue
    decompose "$top"
  done
fi

# Greedy first-fit-decreasing bin packing, largest unit first.
sort -rn "$UNITS_FILE" -o "$UNITS_FILE"

awk -v cap="$CAP_BYTES" -v nbins="$NUM_BINS" -v out="$OUT" -v gradle_home="$GRADLE_HOME" '
BEGIN { FS = "\t" }
{
  size = $1; path = $2;
  best = -1; bestrem = -1;
  for (i = 1; i <= nbins; i++) {
    rem = cap - used[i];
    if (size <= rem && rem > bestrem) { best = i; bestrem = rem; }
  }
  if (best == -1) {
    # Every bin is full (or the unit itself exceeds the cap) — fall back to the
    # least-loaded bin rather than dropping data. Should not happen in practice
    # given decompose() already bounds most units to <= cap.
    best = 1;
    for (i = 2; i <= nbins; i++) if (used[i] < used[best]) best = i;
  }
  used[best] += size;
  rel = path;
  sub("^" gradle_home "/", "", rel);
  print rel "\t" path "\t" best;
}
' "$UNITS_FILE" > "$UNITS_FILE.plan"

while IFS=$'\t' read -r rel abspath bin; do
  dest="$OUT/part-$bin/$rel"
  mkdir -p "$(dirname "$dest")"
  mv "$abspath" "$dest"
done < "$UNITS_FILE.plan"

echo "=================== gradle cache partition report ==================="
for i in $(seq 1 "$NUM_BINS"); do
  du -sh "$OUT/part-$i" 2>/dev/null
done
echo "========================================================================"

# Whatever's left under ~/.gradle (empty dirs after the moves above) isn't needed
# — the runtime stage COPYs the partitions straight back onto a fresh ~/.gradle.
rm -rf "${GRADLE_HOME:?}"
