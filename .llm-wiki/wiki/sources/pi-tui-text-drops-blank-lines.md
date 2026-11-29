---
type: source
title: pi-tui Text renders nothing for a blank string
status: insight
created: 2026-11-29
updated: 2026-11-29
slug: pi-tui-text-drops-blank-lines
---

# pi-tui Text renders nothing for a blank string

pi-tui's Text component returns no line at all for "" or whitespace-only input, so a layout built out of Text children loses its vertical gaps and rows collapse together (pi-market's card padding was the case).

Hand the already-drawn lines over as a one-line component instead: `function fixedLine(text: string): Component { return { render: () => [text], invalidate: () => undefined }; }` and let Box's paddingY supply the blank background lines.

Related measurement rules that held up: truncateToWidth(text, max, ellipsis?, pad?) in pi-tui/dist/utils.js is ANSI-aware, so a coloured line can be cut safely; but cut plain text first whenever the cut decision drives the layout, so widths stay predictable. visibleWidth is the only reliable width measure for CJK and ANSI.



---
*Captured: 2026-11-29*

## Related

_Add links to related pages._
