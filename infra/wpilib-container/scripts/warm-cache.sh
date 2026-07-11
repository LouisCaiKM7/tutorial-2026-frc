#!/usr/bin/env bash
# Pre-warm the Gradle/GradleRIO/WPILib dependency caches into the image layer so
# students never wait on a first-build download mid-class. Runs at image-build
# time (see Dockerfile). Proxy, if any, comes from GRADLE_OPTS set by the caller.
#
# The Day-0 spike (docs/drafts/day0-spike-results.md section 6) confirmed `build`
# and `simulateJava` pull TWO DISTINCT download sets (roboRIO artifacts vs.
# desktop-native/sim artifacts) — both are warmed here.
set -uo pipefail

DEST="${DEST:-/home/coder/lessons}"
REPORT="/home/coder/warm-report.txt"
: > "$REPORT"

overall_ok=1

# 1) Compile every lesson (warms the `build` dependency set + catches API breaks).
for L in "$DEST"/*/ ; do
  name="$(basename "$L")"
  echo ">>> [build] $name"
  if ( cd "$L" && ./gradlew build --no-daemon --console=plain ); then
    echo "BUILD OK   $name" >> "$REPORT"
  else
    echo "BUILD FAIL $name" >> "$REPORT"
    # Lesson 01 is the guaranteed-compiling skeleton; its failure is fatal.
    if [ "$name" = "01-wpilib-structure" ]; then
      overall_ok=0
    fi
  fi
done

# 2) Warm the simulateJava (desktop-native/HALSimWS/Sim-GUI) download set once —
#    shared across all lessons since they pin identical GradleRIO/WPILib versions.
#    Start the sim, let it download + come up, then stop it (it otherwise runs
#    forever). The Sim GUI (wpi.sim.addGui()) needs a real X display even just to
#    start up, so wrap this one-shot warm run in xvfb-run — the runtime container
#    manages its own persistent Xvfb instead (see entrypoint.sh).
echo ">>> [simulateJava warm] 01-wpilib-structure"
(
  cd "$DEST/01-wpilib-structure"
  timeout 180 xvfb-run -a ./gradlew simulateJava --no-daemon --console=plain
  ec=$?
  # 124 = timeout killed a HEALTHY, running sim (expected). 0 shouldn't happen
  # (sim runs forever). Anything else is a real failure.
  if [ "$ec" = "124" ] || [ "$ec" = "0" ]; then
    echo "SIMWARM OK (exit $ec)" >> "$REPORT"
  else
    echo "SIMWARM FAIL (exit $ec)" >> "$REPORT"
  fi
)

echo "=================== warm-cache report ==================="
cat "$REPORT"
echo "========================================================="

# Drop Gradle build outputs (bin/, build/) to keep the image smaller — only the
# dependency CACHES (~/.gradle, ~/wpilib) need to persist, not compiled classes.
#
# EXCEPT build/generated: this is where AdvantageKit's @AutoLog annotation processor
# writes e.g. RollerIOInputsAutoLogged.java (see build.gradle's `annotationProcessor
# "org.littletonrobotics.akit:akit-autolog:..."` line). It's tiny (a handful of small
# .java files) but load-bearing — without it on disk, the Java language server (redhat.java)
# shows "cannot be resolved to a type" on every *IOInputsAutoLogged reference the moment a
# student opens the project, since it doesn't run a full Gradle build on its own. Stash it
# aside before the wipe, then restore it.
for L in "$DEST"/*/ ; do
  gensrc="${L}build/generated"
  if [ -d "$gensrc" ]; then
    mkdir -p /tmp/keep-generated
    mv "$gensrc" "/tmp/keep-generated/$(basename "$L")"
  fi
done
find "$DEST" -type d \( -name build -o -name bin \) -prune -exec rm -rf {} + 2>/dev/null || true
for L in "$DEST"/*/ ; do
  kept="/tmp/keep-generated/$(basename "$L")"
  if [ -d "$kept" ]; then
    mkdir -p "${L}build"
    mv "$kept" "${L}build/generated"
  fi
done
rm -rf /tmp/keep-generated

[ "$overall_ok" = "1" ]
