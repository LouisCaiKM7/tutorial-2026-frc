#!/usr/bin/env bash
# Container entrypoint: start code-server bound to all interfaces on 8080, opened
# on the requested lesson's pre-baked project. The orchestrator (not code-server)
# owns auth: this port is only ever reached through the orchestrator's
# token-checked reverse proxy, never exposed directly — hence --auth none.
set -euo pipefail

LESSON_ID="${LESSON_ID:-01-wpilib-structure}"
PROJECT_DIR="/home/coder/lessons/${LESSON_ID}"

if [ ! -d "$PROJECT_DIR" ]; then
  echo "entrypoint: unknown LESSON_ID='${LESSON_ID}', falling back to 01-wpilib-structure" >&2
  PROJECT_DIR="/home/coder/lessons/01-wpilib-structure"
fi

echo "entrypoint: opening ${PROJECT_DIR} (HALSimWS will listen on :3300 when a sim runs)"
exec code-server \
  --bind-addr 0.0.0.0:8080 \
  --auth none \
  --disable-telemetry \
  --disable-update-check \
  "$PROJECT_DIR"
