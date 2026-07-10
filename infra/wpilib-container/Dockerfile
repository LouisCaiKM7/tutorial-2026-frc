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
#
# Multi-stage (`base` -> `builder` -> `runtime`, see the stage comments below): only
# `runtime` is what gets tagged/pushed. This split exists solely so the warmed
# ~/.gradle cache (~1.3 GB) can be re-layered as several small COPY layers instead of
# one big RUN layer — Vercel Container Registry (VCR) rejects any single compressed
# layer over 500 MB. Push to VCR with buildx + zstd compression (per
# https://vercel.com/docs/container-registry):
#   docker buildx build --platform linux/amd64 \
#     --build-arg WPILIB_PROXY=http://host.docker.internal:15236 \
#     --output "type=image,name=vcr.vercel.com/<team-slug>/<project-slug>/wpilib-lesson:latest,push=true,oci-mediatypes=true,compression=zstd,compression-level=3,force-compression=true" \
#     infra/wpilib-container

FROM eclipse-temurin:17-jdk-jammy AS base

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

# ============================================================================
# `builder`: assembles the 5 lesson projects and warms their Gradle caches.
# Split into its own stage (rather than continuing the `base` stage inline)
# purely so the `runtime` stage below can re-layer the resulting ~1.3 GB
# ~/.gradle cache as several small COPY layers instead of one big RUN layer —
# Vercel Container Registry rejects any single compressed layer over 500 MB
# (see partition-gradle-cache.sh). This stage's own instructions are unchanged
# from the single-stage version of this Dockerfile, so the image-layer cache
# for the actual (slow, network-bound) assemble+warm step is unaffected.
# ============================================================================
FROM base AS builder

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

# --- repack ~/.gradle into N size-capped, VCR-safe partitions (see script header) ---
# Deliberately NOT under scripts/ (COPY'd in bulk above, before the expensive
# assemble+warm-cache RUN): keeping this script in its own late-scripts/ source dir
# means editing it only invalidates this cheap, offline COPY+RUN pair, not the
# network-bound step above.
COPY --chown=coder:coder late-scripts/partition-gradle-cache.sh /home/coder/staging/late-scripts/
RUN bash /home/coder/staging/late-scripts/partition-gradle-cache.sh

# ============================================================================
# `runtime`: the image that actually gets tagged/pushed. Starts fresh from
# `base` (code-server + extensions + Java, no staging/.gradle cruft) and layers
# the builder's output back on in size-capped pieces so no single layer trips
# VCR's 500 MB compressed-layer limit. `base`'s layers are identical to the
# single-stage build this replaced, so they're served from the existing local
# build cache — only the COPY layers below are new.
# ============================================================================
FROM base AS runtime

COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-1/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-2/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-3/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-4/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-5/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-6/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-7/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-8/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-9/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-10/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-11/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-12/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-13/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-14/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-15/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-16/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-17/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-18/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-19/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-20/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-21/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-22/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-23/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-24/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-25/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-26/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-27/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-28/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-29/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-30/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-31/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/gradle-partitions/part-32/ /home/coder/.gradle/
COPY --chown=coder:coder --from=builder /home/coder/lessons /home/coder/lessons

COPY --chown=coder:coder entrypoint.sh /home/coder/entrypoint.sh

# code-server UI
EXPOSE 8080
# HALSimWS (only listens while a simulation is running)
EXPOSE 3300
# noVNC (Sim GUI), only listens while a simulation is running
EXPOSE 6080

ENTRYPOINT ["bash", "/home/coder/entrypoint.sh"]
