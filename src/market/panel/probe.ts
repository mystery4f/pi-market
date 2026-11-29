/**
 * Where a probe may act. `marketSource()` reads whatever `PI_MARKET_DIR` names, so a probe that
 * drives real keys against the default root is not observing the panel — it is editing the user's
 * installed packs, and one stray `x` followed by `enter` uninstalls a pack for real. The guard
 * lives here, in one function a test can hold still, rather than in every probe script.
 *
 * Only the live market is off limits: `PI_CODING_AGENT_DIR` may point anywhere (a probe inside a
 * repo checkout legitimately lives under the agent directory), but no scratch market may be, sit
 * inside, or contain the store a real session reads.
 *
 * @author mystery4f <40482524+mystery4f@users.noreply.github.com>
 */
import { homedir } from "node:os";
import { join, resolve, sep } from "node:path";

/** The one directory a probe must never write: the market a real session reads. */
export function liveMarket(home: string = homedir()): string {
  return join(home, ".pi", "market");
}

/**
 * Point both market variables at `scratch` and refuse a scratch directory that is, contains, or
 * sits inside the live market. Returns the resolved directory, so a caller seeds exactly what the
 * panel will read.
 */
export function prepareProbeEnv(
  env: Record<string, string | undefined>,
  scratch: string,
  home?: string,
): string {
  const target = resolve(scratch);
  const live = resolve(liveMarket(home));
  if (target === live || target.startsWith(`${live}${sep}`) || live.startsWith(`${target}${sep}`)) {
    throw new Error(`probe scratch ${target} overlaps the live market ${live}`);
  }
  env.PI_MARKET_DIR = target;
  env.PI_CODING_AGENT_DIR = target;
  return target;
}
