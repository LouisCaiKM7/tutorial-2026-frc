#!/usr/bin/env bash
# Assemble the 5 per-lesson Gradle projects from the shared template-base + each
# lesson's src/ overlay. Runs at image-build time (see Dockerfile).
set -euo pipefail

STAGING="${STAGING:-/home/coder/staging}"
DEST="${DEST:-/home/coder/lessons}"
BASE="$STAGING/template-base"

mkdir -p "$DEST"

# Generate the Gradle wrapper (8.9) once in the base project using the bootstrap
# Gradle on PATH, so every assembled lesson ships a working ./gradlew.
( cd "$BASE" && gradle wrapper --gradle-version 8.9 --distribution-type bin )

for L in "$STAGING"/lessons/*/ ; do
  name="$(basename "$L")"
  proj="$DEST/$name"
  echo ">>> assembling $name"
  mkdir -p "$proj"
  cp -a "$BASE"/. "$proj"/
  cp -a "$L"/. "$proj"/            # overlay lesson-specific src on top of the base
  # Name the Gradle root project after the lesson (cosmetic, shows in the IDE).
  sed -i "s/^rootProject.name = .*/rootProject.name = \"$name\"/" "$proj/settings.gradle"
  # A README so code-server opens something friendly (workbench.startupEditor: readme).
  if [ ! -f "$proj/README.md" ]; then
    cat > "$proj/README.md" <<EOF
# FRC WPILib Tutorial — lesson \`$name\`

This is your pre-opened, cache-warmed WPILib Java project (GradleRIO 2026.2.1, JDK 17).

- Build: Command Palette → **WPILib: Build Robot Code** (or \`./gradlew build\`).
- Simulate: run \`./gradlew simulateJava\` in the terminal — **not** the Command Palette's
  "WPILib: Simulate Robot Code" button, which runs a Debug build AdvantageKit doesn't
  support on desktop and will crash a few seconds in. The real Sim GUI (Field2d,
  mechanisms) shows in the workbench's Simulation tab; HALSimWS (port 3300,
  path \`/wpilibws\`) is also available for external tools.

Follow the lesson's **Practice** tab for the exercises. The AI assistant only knows what has
been taught up to your current section.
EOF
  fi
done

echo ">>> assembled lessons:" && ls -1 "$DEST"
