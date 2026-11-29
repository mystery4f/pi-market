---
type: source
title: Driving real keys into a live pi session can mutate the user's real state
status: insight
created: 2026-11-29
updated: 2026-11-29
slug: live-key-probe-can-delete-real-market-state
---

# Driving real keys into a live pi session can mutate the user's real state

A probe extension that mounts the real panel (pi -e .tmp/probe-panel-ext.ts, panel built with marketSource()) reads the real ~/.pi/market. Sending keys through a terminal multiplexer into that session is not observation: a stray `x` + `enter` in the confirm state really uninstalled phuryn-pm-skills (9 plugins / 69 skills / 42 prompts), and the registry's packs array went back to [].

Rule: any probe that can mutate must point PI_MARKET_DIR (and PI_CODING_AGENT_DIR) at a temp fixture before the extension loads, the way test/unit/panel/panel.test.ts does with withTempDir + writeRegistryRecord; use the real market only for read-only rendering (render(width) and a settle()), never for a key that ends in an effect.

Recovery is one call: market_install(source, prefix) reinstalls the pack at the same path with the same counts, so a lost pack is recoverable — an unexpected `packs: []` in ~/.pi/market/market.json and a missing <pack> directory is exactly that.

Second trap in the same harness: a fake ui.custom must `await component.settle()` before sending keys, else nothing is selected and no effect fires; and pointing PI_MARKET_DIR/PI_CODING_AGENT_DIR at temp dirs from two test files races under parallel vitest — pass an explicit source to openMarketPanel instead.



---
*Captured: 2026-11-29*

## Related

_Add links to related pages._
