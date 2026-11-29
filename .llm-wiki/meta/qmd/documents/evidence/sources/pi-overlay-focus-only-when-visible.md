---
type: source
title: pi focuses an overlay only if it is already visible
status: insight
created: 2026-11-29
updated: 2026-11-29
slug: pi-overlay-focus-only-when-visible
---

# pi focuses an overlay only if it is already visible

In pi's TUI (dist/bundle/chunks/chunk-V7D5E4XS.js) showOverlay calls setFocus(component) only when isOverlayVisible(entry) is already true at that moment. A custom overlay whose first frame renders after showOverlay therefore sits on screen with the editor still owning the keyboard — every key the panel advertises looks dead.

Reading the state: isFocusable(component) is just "focused" in component, and dispatch is focusedComponent.handleInput(data), so a component without a `focused` field is still perfectly focusable; that field was not the cause.

The fix that worked (pi-market src/market/panel/panel.ts): claim the keyboard once, on the first render frame — `private ownsFocus = false; private claimFocus(): void { if (this.ownsFocus) return; this.ownsFocus = true; this.tui.setFocus(this); }` called from render() after the width/height are set. Only TUI.setFocus(Component | null) is public in @earendil-works/pi-tui/dist/tui.d.ts; focusedComponent is private, so do not read it.

Do not diagnose "dead keys" by guessing at the key map first: reduceKey in isolation and a headless panel render both passed while the live session was broken. Drive the real component inside a real pi pane (herdr) and log every key it receives.



---
*Captured: 2026-11-29*

## Related

_Add links to related pages._
