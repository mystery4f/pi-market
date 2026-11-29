---
type: source
title: pi theme.bg ends with 49, so nested backgrounds cancel the outer one
status: insight
created: 2026-11-29
updated: 2026-11-29
slug: pi-theme-bg-nesting-resets
---

# pi theme.bg ends with 49, so nested backgrounds cancel the outer one

Theme.bg(color, text) in @earendil-works/pi-coding-agent wraps the text and ends the run with \x1b[49m (fg ends with 39m). Painting a selected row with theme.bg("selectedBg", line) inside a card that is already on theme.bg("customMessageBg", …) therefore cancels the card background for the rest of that line — the panel looks torn.

pi's own idiom is one surface: Box(paddingX, paddingY, bgFn) from @earendil-works/pi-tui, two DynamicBorder((t) => theme.fg("border", t)) above and below, and blank lines as a hand-made component because pi-tui's Text renders nothing for an empty string.

Two working repairs (pi-market src/market/panel/render.ts): re-assert the card colour after every reset — `cardBg(theme)` splits on \x1b[49m and re-inserts theme.getBgAnsi("customMessageBg") (getBgAnsi/getFgAnsi expose the raw sequence, theme.colors gives {kind:"rgb",r,g,b}) — and choose the selection token by distance from the card colour instead of a luminance guess: a light theme's selectedBg rgb(223,231,236) is closer to customMessageBg rgb(230,228,238) than toolPendingBg rgb(228,229,230) is, so the naive "too bright, fall back" rule picks the worse fill.

rawKeyHint(key, label) formats through a global theme proxy, so a unit test that renders a footer must call initTheme("dark", false) first (test/support/setup.ts) and must strip ANSI before comparing — the key and its label are always separated by a colour reset.



---
*Captured: 2026-11-29*

## Related

_Add links to related pages._
