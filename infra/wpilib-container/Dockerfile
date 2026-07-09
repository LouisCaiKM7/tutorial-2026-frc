# Production WPILib lesson container for the FRC tutorial site.
#
# Distinct from the throwaway spike image at infra/wpilib-spike/. Bakes in:
#   - code-server + the 4 Java-track extensions from Open VSX (NO C++ extension)
#   - Workspace Trust DISABLED in default user settings (load-bearing; the Day-0
#     spike found WPILib commands silently vanish otherwise)
#   - 5 hand-authored, current (GradleRIO 2026.2.1 / JDK17 / Gradle 8.9) lesson
#     templates in team 6941 house style (TalonFX + AdvantageKit @AutoLog IO)
#   - a WARMED Gradle/GradleRIO cache for BOTH `build` and `simulateJava`
#   - HALSimWS (port 3300) for external telemetry
#   - the real desktop Sim GUI (Glass/ImGui), rendered on a headless Xvfb display and
#     streamed to the browser via x11vnc + noVNC/websockify (port 6080) — students see
#     the actual robot-state window, not just a raw telemetry feed
#
# Build (mainland-China host, through the local proxy):
#   docker build \
#     --build-arg WPILIB_PROXY=http://host.docker.internal:15236 \
#     -t wpilib-lesson:latest infra/wpilib-container
# On a normal (non-proxied) network, omit --build-arg WPILIB_PROXY.

FROM eclipse-temurin:17-jdk-jammy

# --- build-time proxy (China network); cleared before runtime at the bottom ---
# apt goes DIRECT to the Tsinghua mirror below (mainland-hosted, in NO_PROXY) instead
# of through the international proxy — archive.ubuntu.com via the proxy was extremely
# flaky (constant 503s / dropped connections mid-download).
ARG WPILIB_PROXY=
ENV HTTP_PROXY=${WPILIB_PROXY} \
    HTTPS_PROXY=${WPILIB_PROXY} \
    http_proxy=${WPILIB_PROXY} \
    https_proxy=${WPILIB_PROXY} \
    NO_PROXY=localhost,127.0.0.1,host.docker.internal,mirrors.tuna.tsinghua.edu.cn \
    DEBIAN_FRONTEND=noninteractive

# --- switch apt to the Tsinghua University mirror (fast, reliable from mainland China) ---
RUN sed -i \
        -e 's|http://archive.ubuntu.com/ubuntu|https://mirrors.tuna.tsinghua.edu.cn/ubuntu|g' \
        -e 's|http://security.ubuntu.com/ubuntu|https://mirrors.tuna.tsinghua.edu.cn/ubuntu|g' \
        /etc/apt/sources.list

# Retry loop as a safety net (kept cheap — the Tsinghua mirror is normally reliable,
# but transient blips still happen); reuses apt's own .deb cache across attempts.
RUN ok=0; for i in 1 2 3; do \
        rm -rf /var/lib/apt/lists/*; \
        if apt-get update && apt-get install -y --no-install-recommends \
            curl git unzip ca-certificates \
            xvfb x11vnc novnc websockify x11-utils \
            libgl1 libglx-mesa0 libgl1-mesa-dri; \
        then ok=1; break; \
        else echo "apt attempt $i failed, retrying in 5s..."; sleep 5; fi; \
    done; \
    rm -rf /var/lib/apt/lists/*; \
    [ "$ok" = "1" ]

# --- code-server (auto-points its extension gallery at open-vsx.org) ---
RUN curl -fsSL https://code-server.dev/install.sh | sh

# --- bootstrap Gradle 8.9 (only used to generate the project wrappers) ---
ARG GRADLE_VERSION=8.9
RUN curl -fsSL "https://services.gradle.org/distributions/gradle-${GRADLE_VERSION}-bin.zip" -o /tmp/gradle.zip \
    && unzip -q /tmp/gradle.zip -d /opt \
    && rm /tmp/gradle.zip
ENV PATH="/opt/gradle-${GRADLE_VERSION}/bin:${PATH}"

# --- non-root user ---
RUN useradd -m -s /bin/bash coder
USER coder
WORKDIR /home/coder

# --- Java-track extensions from Open VSX (NO ms-vscode.cpptools) ---
RUN code-server --install-extension wpilibsuite.vscode-wpilib \
    && code-server --install-extension redhat.java \
    && code-server --install-extension vscjava.vscode-java-debug \
    && code-server --install-extension vscjava.vscode-gradle

# --- default code-server user settings (Workspace Trust OFF is load-bearing) ---
COPY --chown=coder:coder config/code-server-user-settings.json \
     /home/coder/.local/share/code-server/User/settings.json

# --- lesson template sources + build scripts ---
COPY --chown=coder:coder template-base /home/coder/staging/template-base
COPY --chown=coder:coder lessons       /home/coder/staging/lessons
COPY --chown=coder:coder scripts       /home/coder/staging/scripts

# --- assemble the 5 projects, then warm the Gradle cache (build + simulateJava) ---
# Gradle needs the proxy as JVM system properties (it ignores HTTP_PROXY env). The proxy
# has been intermittently dropping TLS connections to EVERY international host it's asked
# to reach (frcmaven.wpi.edu, plugins.gradle.org, maven.ctr-electronics.com alike) — not
# one bad host, just a flaky link. org.gradle.internal.repository.max.tentatives makes
# Gradle retry an individual failed download several times before giving up, so a single
# transient drop doesn't fail the whole multi-lesson build.
ENV GRADLE_OPTS="-Dhttp.proxyHost=host.docker.internal -Dhttp.proxyPort=15236 -Dhttps.proxyHost=host.docker.internal -Dhttps.proxyPort=15236 -Dhttp.nonProxyHosts=localhost|127.0.0.1 -Dorg.gradle.internal.repository.max.tentatives=10 -Dorg.gradle.internal.repository.initial.backoff.ms=1000 -Dorg.gradle.internal.http.connectionTimeout=60000 -Dorg.gradle.internal.http.socketTimeout=60000"
# Outer retry loop as a second line of defense (e.g. if the proxy is down entirely for a
# stretch, not just dropping individual connections). Gradle's own cache in ~/.gradle
# means a retry only re-fetches whatever the previous attempt didn't finish.
RUN ok=0; for i in 1 2 3 4 5; do \
        if bash /home/coder/staging/scripts/assemble-templates.sh \
            && bash /home/coder/staging/scripts/warm-cache.sh; \
        then ok=1; break; \
        else echo "assemble/warm-cache attempt $i failed, retrying in 10s..."; sleep 10; fi; \
    done; \
    [ "$ok" = "1" ]

# --- clear proxy + build-only GRADLE_OPTS so the runtime image is network-portable ---
ENV HTTP_PROXY= HTTPS_PROXY= http_proxy= https_proxy= GRADLE_OPTS=

COPY --chown=coder:coder entrypoint.sh /home/coder/entrypoint.sh

# code-server UI
EXPOSE 8080
# HALSimWS (only listens while a simulation is running)
EXPOSE 3300

ENTRYPOINT ["bash", "/home/coder/entrypoint.sh"]
