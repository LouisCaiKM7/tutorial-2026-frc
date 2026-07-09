#!/usr/bin/env bash
# Container entrypoint: start code-server bound to all interfaces on 8080, opened
# on the requested lesson's pre-baked project. The orchestrator (not code-server)
# owns auth: this port is only ever reached through the orchestrator's
# token-checked reverse proxy, never exposed directly — hence --auth none.
set -euo pipefail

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
