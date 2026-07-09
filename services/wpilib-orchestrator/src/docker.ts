/**
 * Thin wrapper over the `docker` CLI (works on Windows/Docker Desktop and Linux
 * alike, no native bindings). Each session gets one `--rm` container publishing
 * code-server (8080), HALSimWS (3300), and noVNC (6080, the Sim GUI) on random
 * localhost host ports, which the proxy then targets.
 */

import { execFile } from "node:child_process";
import { config } from "./config.js";
import { log } from "./logger.js";

export const MANAGED_LABEL = "wpilib.orchestrator";

export interface ContainerPorts {
  httpPort: number;
  simPort: number;
  vncPort: number;
}

function docker(args: string[], timeoutMs = 30_000): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(config.dockerBin, args, { timeout: timeoutMs }, (err, stdout, stderr) => {
      if (err) {
        reject(new Error(`docker ${args.join(" ")} failed: ${stderr || err.message}`));
        return;
      }
      resolve(stdout.trim());
    });
  });
}

/** Verify the daemon is reachable and the lesson image exists locally. */
export async function preflight(): Promise<void> {
  await docker(["version", "--format", "{{.Server.Version}}"]);
  const imgs = await docker(["images", "-q", config.image]);
  if (!imgs.trim()) {
    throw new Error(
      `image "${config.image}" not found locally. Build it first: ` +
        `docker build -t ${config.image} infra/wpilib-container`,
    );
  }
}

/** Start a container for a session. Returns its container id. */
export async function startContainer(opts: {
  sessionKey: string;
  lessonId: string;
  containerName: string;
}): Promise<string> {
  const envArgs: string[] = [];
  const env = { LESSON_ID: opts.lessonId, ...config.containerEnv };
  for (const [k, v] of Object.entries(env)) {
    envArgs.push("-e", `${k}=${v}`);
  }

  const limitArgs: string[] = [];
  if (config.containerMemory) limitArgs.push("--memory", config.containerMemory);
  if (config.containerCpus) limitArgs.push("--cpus", config.containerCpus);

  const args = [
    "run",
    "-d",
    "--rm",
    "--name",
    opts.containerName,
    "-l",
    `${MANAGED_LABEL}=1`,
    "-l",
    `wpilib.session=${opts.sessionKey}`,
    ...limitArgs,
    ...envArgs,
    // Bind to localhost only — the proxy runs on this same host.
    "-p",
    `127.0.0.1::${config.containerHttpPort}`,
    "-p",
    `127.0.0.1::${config.containerSimPort}`,
    "-p",
    `127.0.0.1::${config.containerVncPort}`,
    config.image,
  ];

  const id = await docker(args, 60_000);
  log.info("container started", { id: id.slice(0, 12), lesson: opts.lessonId });
  return id;
}

/** Read the host ports Docker assigned to 8080, 3300, and 6080 for a container. */
export async function getPorts(containerId: string): Promise<ContainerPorts> {
  const http = await docker(["port", containerId, String(config.containerHttpPort)]);
  const sim = await docker(["port", containerId, String(config.containerSimPort)]);
  const vnc = await docker(["port", containerId, String(config.containerVncPort)]);
  const httpPort = parsePort(http);
  const simPort = parsePort(sim);
  const vncPort = parsePort(vnc);
  if (!httpPort || !simPort || !vncPort) {
    throw new Error(
      `could not parse published ports (http="${http}", sim="${sim}", vnc="${vnc}")`,
    );
  }
  return { httpPort, simPort, vncPort };
}

function parsePort(portLine: string): number | null {
  // `docker port` prints e.g. "127.0.0.1:49215" (possibly several lines).
  const first = portLine.split(/\r?\n/)[0]?.trim() ?? "";
  const m = first.match(/:(\d+)$/);
  return m ? Number.parseInt(m[1], 10) : null;
}

/** Stop (and, via --rm, remove) a container. Best-effort. */
export async function stopContainer(containerId: string): Promise<void> {
  try {
    await docker(["stop", "-t", "5", containerId], 30_000);
    log.info("container stopped", { id: containerId.slice(0, 12) });
  } catch (err) {
    log.warn("container stop failed (may already be gone)", {
      id: containerId.slice(0, 12),
      err: String(err),
    });
  }
}

/** Ids of all containers this orchestrator manages (by label). */
export async function listManaged(): Promise<string[]> {
  const out = await docker(["ps", "-q", "--filter", `label=${MANAGED_LABEL}=1`]);
  return out ? out.split(/\r?\n/).filter(Boolean) : [];
}

/** Stop every managed container (used on shutdown / startup cleanup). */
export async function stopAllManaged(): Promise<void> {
  const ids = await listManaged();
  await Promise.all(ids.map(stopContainer));
}
