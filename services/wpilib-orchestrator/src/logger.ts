/** Tiny structured logger — no dependency, timestamped single-line JSON-ish output. */

type Level = "debug" | "info" | "warn" | "error";

function emit(level: Level, msg: string, meta?: Record<string, unknown>) {
  const ts = new Date().toISOString();
  const suffix = meta && Object.keys(meta).length ? " " + JSON.stringify(meta) : "";
  // eslint-disable-next-line no-console
  console[level === "debug" ? "log" : level](`${ts} [${level}] ${msg}${suffix}`);
}

export const log = {
  debug: (m: string, meta?: Record<string, unknown>) => emit("debug", m, meta),
  info: (m: string, meta?: Record<string, unknown>) => emit("info", m, meta),
  warn: (m: string, meta?: Record<string, unknown>) => emit("warn", m, meta),
  error: (m: string, meta?: Record<string, unknown>) => emit("error", m, meta),
};
