import { appendFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { marketDir } from "./paths.ts";

/**
 * Structured log lines for the market. Silent unless `PI_MARKET_LOG` is set, so a normal session
 * writes nothing; when on, each event is one JSON line under `<market>/logs/market.log`.
 */
export type LogLevel = "debug" | "info" | "warn" | "error";

export type LogFields = Record<string, unknown>;

/** `PI_MARKET_LOG=1` (or true/on/debug) turns logging on; anything else leaves the plugin silent. */
export function logEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const value = env.PI_MARKET_LOG?.trim().toLowerCase();
  return value === "1" || value === "true" || value === "on" || value === "debug";
}

/** Where the log lines land: beside the packs, so one directory holds everything the plugin writes. */
export function logPath(env: NodeJS.ProcessEnv = process.env): string {
  return join(marketDir(env), "logs", "market.log");
}

export function logEvent(
  level: LogLevel,
  event: string,
  fields: LogFields = {},
  env: NodeJS.ProcessEnv = process.env,
): void {
  if (!logEnabled(env)) return;
  const line = JSON.stringify({ time: new Date().toISOString(), level, event, ...fields });
  try {
    const file = logPath(env);
    mkdirSync(dirname(file), { recursive: true });
    appendFileSync(file, `${line}\n`, "utf8");
  } catch {
    // A broken log file must never break an install.
  }
}

export const log = {
  debug: (event: string, fields?: LogFields) => logEvent("debug", event, fields),
  info: (event: string, fields?: LogFields) => logEvent("info", event, fields),
  warn: (event: string, fields?: LogFields) => logEvent("warn", event, fields),
  error: (event: string, fields?: LogFields) => logEvent("error", event, fields),
};
