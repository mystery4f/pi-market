# Acceptance run

What one real source proves, and how to repeat it. The source is
[phuryn/pm-skills](https://github.com/phuryn/pm-skills) (`marketplace.json`, version 2.3.0), nine
plugins, the largest Claude-format marketplace we know of that ships both skills and commands.

## What the run showed (2026-11-20)

| Step | Result |
| --- | --- |
| `installSource` on a local clone of pm-skills | adapter `claude-marketplace`, 9 plugins, commit `local-…` |
| skills converted | 72 directories under `generated/skills/` |
| commands converted | 42 prompt templates under `generated/prompts/` |
| errors | none |
| rewrite records | 44 distinct changes, 0 unresolved |
| tombstones | 3: `pm-ai-shipping-code-review`, `-intended-vs-implemented`, `-shipping-artifacts`, all installed and flagged |
| `pack.json` | 9 plugins, artifacts and rewrites listed, `where` is a pack-relative path |
| `package.json` bridge | `pi-market-bridge-<slug>` declaring `./generated/skills` and `./generated/prompts` |
| `settings.json` | one entry appended, the pre-existing `model` key byte-identical |

Skills and commands that share a name inside one plugin (`pm-product-strategy/business-model`,
`pm-execution/pre-mortem`, `pm-toolkit/draft-nda`) both install: pi resolves them in separate
namespaces (skills by `Skill(name)`, prompts by `/name`).

## Repeat it

```sh
git clone --depth 1 https://github.com/phuryn/pm-skills .tmp/pm-skills
npm run acceptance -- .tmp/pm-skills
```

The script installs into `.tmp/acceptance/run/`, never into the real market, and prints the counts
above. It exits non-zero on a bad source argument; a rewrite that failed to land is reported on the
last line as `rewrites broken: …`, so a silent converter regression shows up here first.

## Interactive check

The panel needs the terminal UI, so it cannot run headless:

```sh
pi install /absolute/path/to/pi-market
# in pi: /reload
# in pi: /market panel
```

Then walk the list with the arrow keys, `/` to filter, `enter` for the details page (skills,
prompts, skipped entries), `u` to update the selected pack, `t` to disable or enable it, `x` twice
to remove it, `alt+q` to close. `pi-market` in the widget line reflects the pack count on the next
refresh.

## Watch the panel without a terminal

The panel is a component, so it can be rendered headless with pi's real theme and the market
`PI_MARKET_DIR` names:

```sh
node scripts/shot/render.mjs after        # .tmp/shot/after-{dark,light}-{120x40,80x24}.ansi
node scripts/shot/gen-html.mjs after-dark-120x40
```

`render.mjs` builds the shipped `MarketPanel`, settles one reload and writes the lines plus a
`.plain` and a `.meta.json` per theme and size. `gen-html.mjs` turns one dump into a page whose
terminal area is exactly `cols x rows`, filled with the dump's own card colour — without it the
page background shows through between line boxes and the mock looks striped. This is evidence of
layout and colour, not of pi's own chrome: it proves the card, not the window around it.

## Drive real keys without touching the real market

```sh
pi -e scripts/panel-probe.ts -ne -ns --no-mcp --no-session -n panel-probe
```

The probe moves `PI_MARKET_DIR` and `PI_CODING_AGENT_DIR` into `.tmp/probe-market` before it builds
the panel, then logs every key and the lines it rendered to `.tmp/probe-panel.log`. Send keys into
that pane and read the log; a key that installs, disables or removes acts on the scratch market only.
`prepareProbeEnv` throws if the scratch path is, sits inside, or contains the live market — the guard that
keeps a keystroke experiment from uninstalling a pack for real.
