// Real-state capture: the shipped panel component, pi's real theme, the real market source.
// Writes one ANSI dump per theme/size so a rasterizer can turn it into a screenshot.
import { mkdirSync, writeFileSync } from "node:fs";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createJiti } from "jiti";

const repo = join(import.meta.dirname, "..", "..");
// The package exports no `main`, so the dist directory is found on disk: the repo's own
// devDependency first, then whatever global install `PI_PI_DIST` names.
const candidates = [
  join(repo, "node_modules", "@earendil-works", "pi-coding-agent", "dist"),
  process.env.PI_PI_DIST ?? "",
].filter((candidate) => candidate !== "");
const piDist = candidates.find((candidate) => existsSync(candidate));
if (piDist === undefined) throw new Error(`pi-coding-agent dist not found: ${candidates.join(", ")}`);

const themeMod = await import(pathToFileURL(join(piDist, "modes/interactive/theme/theme.js")).href);

const jiti = createJiti(import.meta.url, { interopDefault: true });
const { MarketPanel } = await jiti.import(join(repo, "src/market/panel/panel.ts"));
const { marketSource } = await jiti.import(join(repo, "src/market/panel/source.ts"));

const label = process.argv[2] ?? "shot";
const outDir = join(repo, ".tmp/shot");
mkdirSync(outDir, { recursive: true });

for (const themeName of ["dark", "light"]) {
  themeMod.initTheme(themeName);
  const theme = themeMod.theme;
  for (const [cols, rows] of [
    [120, 40],
    [80, 24],
  ]) {
    // open.ts: overlay 90% wide, maxHeight 80%; height() is terminal rows - 2.
    const width = Math.max(20, Math.floor(cols * 0.9));
    const maxHeight = Math.floor(rows * 0.8);
    const height = Math.min(rows - 2, maxHeight);
    const tui = { requestRender() {}, setFocus() {}, terminal: { rows } };
    const panel = new MarketPanel({
      tui,
      theme,
      done() {},
      source: marketSource(),
      height: () => height,
    });
    await panel.settle();
    const lines = panel.render(width);
    const file = join(outDir, `${label}-${themeName}-${cols}x${rows}.ansi`);
    writeFileSync(file, `${lines.join("\n")}\n`, "utf8");
    const plain = lines.join("\n").replaceAll(/\u001b\[[0-9;]*m/g, "");
    writeFileSync(join(outDir, `${label}-${themeName}-${cols}x${rows}.plain`), `${plain}\n`, "utf8");
    console.log(`${themeName} ${cols}x${rows} width=${width} height=${height} lines=${lines.length}`);
    const colors = theme.colors;
    writeFileSync(
      join(outDir, `${label}-${themeName}-${cols}x${rows}.meta.json`),
      JSON.stringify(
        {
          label,
          provenance: "real state: shipped MarketPanel + pi theme + the market PI_MARKET_DIR names",
          themeName,
          appearance: theme.appearance,
          cols,
          rows,
          width,
          height,
          lines: lines.length,
          background: colors.background,
          text: colors.text,
          pageBg: themeMod.getThemeExportColors(themeName)?.pageBg ?? null,
        },
        null,
        2,
      ),
      "utf8",
    );
  }
}
