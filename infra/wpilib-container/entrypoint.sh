#!/usr/bin/env bash
# Container entrypoint: start code-server bound to all interfaces on 8080, opened
# on the requested lesson's pre-baked project. code-server itself owns no auth
# (--auth none) because each Vercel Sandbox session is its own isolated microVM —
# only the student who created it (via the same-origin /api/workbench-session
# route) ever receives its URL; there's no shared host in front of it to add auth
# to (see ARCHITECTURE.md §4). Vercel Sandbox does NOT run this as a Docker
# ENTRYPOINT for custom images — app/api/workbench-session explicitly
# `runCommand()`s this script (detached) after the sandbox is created/resumed.
# `docker run` (ad hoc local testing, see infra/wpilib-container/README.md) is the
# one path where Docker's own ENTRYPOINT mechanism actually invokes this file.
set -euo pipefail

# --- reassemble any ~/.gradle files that partition-gradle-cache.sh byte-split at
# image-build time (a single file too large for one Vercel Container Registry
# layer, e.g. a big native .so an artifact transform produces as one opaque blob —
# see that script's header). Must happen before anything touches ~/.gradle.
GRADLE_HOME="${HOME}/.gradle"
if [ -d "$GRADLE_HOME" ]; then
  find "$GRADLE_HOME" -name '*.gscsplit' 2>/dev/null \
    | sed -E 's/\.[0-9]{3}\.gscsplit$//' \
    | sort -u \
    | while IFS= read -r base; do
        cat "$base".*.gscsplit > "$base"
        rm -f "$base".*.gscsplit
      done
fi

# --- headless X display for the WPILib Sim GUI (Glass/ImGui), captured over VNC
# and streamed to the browser via noVNC/websockify (0.0.0.0:6080 so Docker's port
# publishing can reach it). Persistent for the container's lifetime; `simulateJava`
# (run from the code-server integrated terminal, which inherits DISPLAY via exec
# below) just draws into it whenever a student runs a simulation. Software-rendered
# (llvmpipe via Mesa) since there's no GPU in the container.
export DISPLAY=:99
export LIBGL_ALWAYS_SOFTWARE=1
Xvfb :99 -screen 0 1280x800x24 -nolisten tcp &
for i in $(seq 1 50); do
  [ -e /tmp/.X11-unix/X99 ] && break
  sleep 0.1
done
x11vnc -display :99 -nopw -shared -forever -localhost -quiet -rfbport 5900 &
websockify --web=/usr/share/novnc 0.0.0.0:6080 localhost:5900 &

LESSON_ID="${LESSON_ID:-01-wpilib-structure}"
PROJECT_DIR="/home/coder/lessons/${LESSON_ID}"

if [ ! -d "$PROJECT_DIR" ]; then
  echo "entrypoint: unknown LESSON_ID='${LESSON_ID}', falling back to 01-wpilib-structure" >&2
  PROJECT_DIR="/home/coder/lessons/01-wpilib-structure"
fi

echo "entrypoint: opening ${PROJECT_DIR} (HALSimWS on :3300, Sim GUI over noVNC on :6080, both only while a sim runs)"
exec code-server \
  --bind-addr 0.0.0.0:8080 \
  --auth none \
  --disable-telemetry \
  --disable-update-check \
  "$PROJECT_DIR"
