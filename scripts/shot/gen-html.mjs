// Turn one ANSI dump into a self-describing HTML page whose terminal area is exactly cols x rows.
import { readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import Convert from "ansi-to-html";

const outDir = join(import.meta.dirname, "..", "..", ".tmp", "shot");
const files = process.argv.slice(2);

for (const name of files) {
  const stem = basename(name, ".ansi");
  const ansi = readFileSync(join(outDir, `${stem}.ansi`), "utf8");
  const meta = JSON.parse(readFileSync(join(outDir, `${stem}.meta.json`), "utf8"));
  const convert = new Convert({ fg: meta.pageBg ?? "#000000", bg: meta.pageBg ?? "#000000", newline: true, escapeXML: true });
  const body = convert.toHtml(ansi);
  // The dump's own card colour fills the line gaps; without it the page background shows through
  // between rows and the simulated terminal looks striped.
  const cardMatch = /\[48;2;(\d+);(\d+);(\d+)m/.exec(ansi);
  const card = cardMatch ? `rgb(${cardMatch[1]}, ${cardMatch[2]}, ${cardMatch[3]})` : (meta.pageBg ?? "#000000");
  const html = `<!doctype html>
<meta charset="utf-8">
<title>${stem}</title>
<style>
  html, body { margin: 0; padding: 0; background: ${meta.pageBg}; }
  #term { background: ${card}; }
  #term {
    box-sizing: border-box;
    width: ${meta.cols}ch;
    font: 14px/17px "Cascadia Mono", "Consolas", "DejaVu Sans Mono", monospace;
    white-space: pre;
    padding: 0;
    margin: 0;
  }
  #term pre { margin: 0; font: inherit; white-space: pre; }
  #caption {
    width: ${meta.cols}ch;
    font: 11px/14px "Cascadia Mono", "Consolas", monospace;
    color: #8a8a8a;
    padding: 4px 0 0 0;
    white-space: pre;
  }
</style>
<body>
<div id="term"><pre>${body}</pre></div>
<div id="caption">${meta.provenance} · theme ${meta.themeName} (${meta.appearance}) · terminal ${meta.cols}x${meta.rows} · panel ${meta.width}x${meta.height}</div>
</body>
`;
  writeFileSync(join(outDir, `${stem}.html`), html, "utf8");
  console.log(`html ${stem}  ${meta.cols}x${meta.rows} ${meta.width}x${meta.height}`);
}
