/**
 * The panel's key map: one source of truth. The footer string and the tests derive from it;
 * nothing else hard-codes a key.
 *
 * @author mystery4f <40482524+mystery4f@users.noreply.github.com>
 */
import { rawKeyHint } from "@earendil-works/pi-coding-agent";

export type PanelScope = "all" | "list" | "detail" | "confirmRemove" | "install";

/** What the footer knows about the page, so a key that cannot act is not offered. */
export interface FooterOptions {
  readonly filter?: boolean;
}

export interface KeyMapEntry {
  key: string;
  label: string;
  scope: PanelScope;
  /** Hide the hint unless the page can honour it; `esc` clears a filter only once one exists. */
  when?: (options: FooterOptions) => boolean;
}

export const KEY_MAP: readonly KeyMapEntry[] = [
  { key: "alt+q", label: "close", scope: "all" },
  { key: "down", label: "next", scope: "list" },
  { key: "up", label: "previous", scope: "list" },
  { key: "enter", label: "open details", scope: "list" },
  { key: "/", label: "filter", scope: "list" },
  {
    key: "esc",
    label: "clear filter",
    scope: "list",
    when: (options) => options.filter === true,
  },
  { key: "u", label: "update", scope: "list" },
  { key: "shift+u", label: "update all", scope: "list" },
  { key: "i", label: "install", scope: "list" },
  { key: "t", label: "toggle", scope: "list" },
  { key: "x", label: "remove", scope: "list" },
  { key: "up", label: "scroll up", scope: "detail" },
  { key: "down", label: "scroll down", scope: "detail" },
  { key: "left", label: "back", scope: "detail" },
  { key: "enter", label: "confirm", scope: "confirmRemove" },
  { key: "esc", label: "cancel", scope: "confirmRemove" },
  { key: "tab", label: "next field", scope: "install" },
  { key: "enter", label: "install", scope: "install" },
  { key: "esc", label: "cancel", scope: "install" },
];

/** The entries the footer offers on the current page, in map order. */
export function footerEntries(
  scope: PanelScope,
  options: FooterOptions = {},
): readonly KeyMapEntry[] {
  return KEY_MAP.filter((entry) => {
    if (entry.scope !== scope && entry.scope !== "all") return false;
    return entry.when === undefined || entry.when(options);
  });
}

/**
 * The footer for the current page, formatted by pi's own hint helper so the key text matches every
 * other dialog (`option` instead of `alt` on a Mac), e.g. `alt+q close · down next`.
 */
/** The footer pieces, one per visible key, formatted by pi's own hint helper. */
export function footerHints(scope: PanelScope, options: FooterOptions = {}): readonly string[] {
  return footerEntries(scope, options).map((entry) => rawKeyHint(entry.key, entry.label));
}

/**
 * The footer for the current page, formatted by pi's own hint helper so the key text matches every
 * other dialog (`option` instead of `alt` on a Mac), e.g. `alt+q close · down next`.
 */
export function footerFor(
  scope: PanelScope,
  options: FooterOptions = {},
  separator = " · ",
): string {
  return footerHints(scope, options).join(separator);
}
