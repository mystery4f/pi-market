/**
 * A key probe for the panel, run against a scratch market instead of the live one:
 *
 *   pi -e scripts/panel-probe.ts -ne -ns --no-mcp --no-session -n panel-probe
 *
 * It mounts the shipped `MarketPanel` in a real session, logs every key the component receives
 * together with the lines it then renders, and writes nothing else. `prepareProbeEnv` moves both
 * market variables into `.tmp/probe-market` before the panel is built, so a key that installs or
 * removes changes the scratch market — never the packs the user actually reads.
 *
 * @author mystery4f <40482524+mystery4f@users.noreply.github.com>
 */
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { MarketPanel } from "../src/market/panel/panel.ts";
import { prepareProbeEnv } from "../src/market/panel/probe.ts";
import { marketSource } from "../src/market/panel/source.ts";

const REPO = join(import.meta.dirname, "..");
const SCRATCH = join(REPO, ".tmp", "probe-market");
const LOG = join(REPO, ".tmp", "probe-panel.log");
const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

const strip = (text: string): string => text.replace(ANSI, "").trimEnd();

export default function panelProbe(pi: ExtensionAPI): void {
  pi.on("session_start", async (_event, ctx) => {
    if (ctx.mode !== "tui" || !ctx.hasUI) return;
    rmSync(SCRATCH, { recursive: true, force: true });
    mkdirSync(join(SCRATCH, "skills"), { recursive: true });
    prepareProbeEnv(process.env, SCRATCH);
    writeFileSync(LOG, `probe market set to ${SCRATCH}\n`);

    // `marketSource()` reads the environment at call time, so building it here is what keeps the
    // panel on the scratch market rather than the live one.
    await ctx.ui.custom<void>(
      (tui, theme, _keybindings, done) => {
        const panel = new MarketPanel({
          tui,
          theme,
          done: () => done(undefined),
          source: marketSource(),
          height: () => tui.terminal.rows - 2,
        });
        const raw = panel.handleInput.bind(panel);
        panel.handleInput = (data: string): void => {
          raw(data);
          const lines = panel
            .render(100)
            .map(strip)
            .filter((line) => line.trim() !== "");
          appendFileSync(LOG, `key ${JSON.stringify(data)} -> ${lines.join(" | ")}\n`);
        };
        return panel;
      },
      { overlay: true, overlayOptions: () => ({ width: "90%", maxHeight: "80%", margin: 1 }) },
    );
  });
}
