/**
 * The probe guard: the one thing standing between a keystroke experiment and the user's real
 * market. It is small, so the tests are too.
 *
 * @author mystery4f <40482524+mystery4f@users.noreply.github.com>
 */
import { describe, expect, it } from "vitest";
import { liveMarket, prepareProbeEnv } from "../../../src/market/panel/probe.ts";
import { withTempDir } from "../../support/fixtures.ts";

describe("probe guard", () => {
  it("points both market variables at the scratch directory", async () => {
    await withTempDir(async (dir) => {
      const env: Record<string, string | undefined> = {};
      const target = prepareProbeEnv(env, dir);
      expect(env.PI_MARKET_DIR).toBe(target);
      expect(env.PI_CODING_AGENT_DIR).toBe(target);
      expect(env.PI_MARKET_DIR).toBe(env.PI_CODING_AGENT_DIR);
    });
  });

  it("refuses the live market, a directory inside it, and a directory containing it", () => {
    const home = "C:/Users/probe";
    const live = liveMarket(home);
    for (const scratch of [live, `${live}/scratch`, "C:/Users/probe/.pi"]) {
      const env: Record<string, string | undefined> = {};
      expect(() => prepareProbeEnv(env, scratch, home)).toThrow(/live market/);
      expect(env.PI_MARKET_DIR).toBeUndefined();
    }
  });

  it("accepts a scratch market that merely shares the prefix, and one inside a repo", () => {
    const env: Record<string, string | undefined> = {};
    const target = prepareProbeEnv(env, "C:/Users/probe/.pi/market-probe", "C:/Users/probe");
    expect(target.endsWith("market-probe")).toBe(true);
    expect(env.PI_MARKET_DIR).toBe(target);

    const repo = prepareProbeEnv({}, "C:/work/repo/.tmp/probe-market", "C:/Users/probe");
    expect(repo.endsWith("probe-market")).toBe(true);
  });
});
