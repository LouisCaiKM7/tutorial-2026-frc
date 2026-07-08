#!/usr/bin/env bash
# --- SPIKE CODE, NOT PRODUCTION ---
# Starts the wpilib-spike container with:
#  - code-server web UI on host port 8080
#  - HALSimWS websocket port (default 3300 per allwpilib docs) on host 3300
#  - proxy env vars so gradle/GradleRIO dependency downloads work from
#    inside the container on this mainland-China network. NOTE: Gradle does
#    NOT read HTTP_PROXY/HTTPS_PROXY automatically -- it needs JVM system
#    properties, normally supplied via ~/.gradle/gradle.properties or
#    GRADLE_OPTS. We set both env vars (for curl/apt-style tools the
#    extension or wizard might shell out to) and GRADLE_OPTS (for gradlew
#    itself).
set -euo pipefail

docker rm -f wpilib-spike >/dev/null 2>&1 || true

docker run -d \
  --name wpilib-spike \
  -p 8080:8080 \
  -p 3300:3300 \
  -e HTTP_PROXY=http://host.docker.internal:15236 \
  -e HTTPS_PROXY=http://host.docker.internal:15236 \
  -e http_proxy=http://host.docker.internal:15236 \
  -e https_proxy=http://host.docker.internal:15236 \
  -e GRADLE_OPTS="-Dhttp.proxyHost=host.docker.internal -Dhttp.proxyPort=15236 -Dhttps.proxyHost=host.docker.internal -Dhttps.proxyPort=15236" \
  wpilib-spike:latest

echo "Container started. code-server: http://localhost:8080  HALSimWS: ws://localhost:3300/wpilibws"
