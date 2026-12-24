import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { logEnabled, logEvent, logPath } from "../../src/market/log.ts";
import { withTempDir } from "../support/fixtures.ts";

describe("log", () => {
  it("stays silent unless PI_MARKET_LOG asks for it", async () => {
    await withTempDir(async (dir) => {
      const env = { PI_MARKET_DIR: join(dir, "market") };
      expect(logEnabled(env)).toBe(false);
      logEvent("info", "silent event", { a: 1 }, env);
      await expect(readFile(logPath(env), "utf8")).rejects.toThrow();
    });
  });

  it("appends one JSON line per event when enabled", async () => {
    await withTempDir(async (dir) => {
      const env = { PI_MARKET_DIR: join(dir, "market"), PI_MARKET_LOG: "1" };
      expect(logEnabled(env)).toBe(true);
      logEvent("info", "pack installed", { slug: "a", skills: 2 }, env);
      logEvent("warn", "entry skipped", { message: "no description" }, env);
      const lines = (await readFile(logPath(env), "utf8")).trim().split("\n");
      expect(lines).toHaveLength(2);
      const first = JSON.parse(lines[0] ?? "");
      expect(first).toMatchObject({
        level: "info",
        event: "pack installed",
        slug: "a",
        skills: 2,
      });
      expect(typeof first.time).toBe("string");
      expect(JSON.parse(lines[1] ?? "")).toMatchObject({ level: "warn", event: "entry skipped" });
    });
  });
});
