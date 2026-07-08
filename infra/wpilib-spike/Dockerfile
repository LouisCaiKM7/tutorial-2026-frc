# --- SPIKE CODE, NOT PRODUCTION ---
# Purpose: Day-0 spike to validate that code-server + the WPILib VS Code
# extension (Java-only track) can create/build/simulate a WPILib project
# headlessly, per docs/drafts/wpilib-embed.md section 6.1 / 8.1 / 8.5.
#
# Deliberately simple / throwaway:
#  - no multi-stage build, no non-root user, no pinned extension versions,
#  - no pre-warmed Gradle cache (that's the whole point of step 6: we WANT
#    to time a cold first build).
# A production image should add all of the above.

FROM eclipse-temurin:17-jdk-jammy

# Proxy is needed because this machine is in mainland China; containers
# don't inherit the host's npm proxy config automatically. Pass with:
#   --build-arg HTTP_PROXY=http://host.docker.internal:15236
#   --build-arg HTTPS_PROXY=http://host.docker.internal:15236
ARG HTTP_PROXY
ARG HTTPS_PROXY
ENV HTTP_PROXY=${HTTP_PROXY} \
    HTTPS_PROXY=${HTTPS_PROXY} \
    http_proxy=${HTTP_PROXY} \
    https_proxy=${HTTPS_PROXY} \
    DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y --no-install-recommends \
        curl git unzip ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# --- code-server install ---
# Official install script; code-server auto-patches product.json to point
# its default extension gallery at open-vsx.org (no Microsoft marketplace).
RUN curl -fsSL https://code-server.dev/install.sh | sh

# --- WPILib Java-track extensions, from Open VSX (code-server's default
# marketplace) --- deliberately NOT installing ms-vscode.cpptools / C++
# track, per wpilib-embed.md #4 (MS C/C++ extension license lockdown).
RUN code-server --install-extension wpilibsuite.vscode-wpilib \
    && code-server --install-extension redhat.java \
    && code-server --install-extension vscjava.vscode-java-debug \
    && code-server --install-extension vscjava.vscode-gradle

# Workspace where the WPILib project will be created via the extension's
# "Create a new project" command (driven from the command palette).
RUN mkdir -p /root/projects
WORKDIR /root/projects

EXPOSE 8080
# HALSimWS default port/path per allwpilib docs (halsim_ws_core):
# port 3300, resource path /wpilibws, plain JSON-over-WebSocket.
EXPOSE 3300

# --auth none: spike only, never do this for the real multi-tenant image.
CMD ["code-server", "--bind-addr", "0.0.0.0:8080", "--auth", "none", "/root/projects"]
