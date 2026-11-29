/**
 * A theme that passes text through: the layout and the key map are what the panel tests are
 * about, and a colour that changes every token would only make the assertions unreadable.
 * `colors` and `getBgAnsi` are real enough for the parts that inspect a token.
 *
 * @author mystery4f <40482524+mystery4f@users.noreply.github.com>
 */
import type { Theme } from "@earendil-works/pi-coding-agent";

/** A dark `selectedBg`, so the selection keeps the theme's own token instead of the light fallback. */
const SELECTED_BG = { kind: "rgb", r: 48, g: 46, b: 62 } as const;

export function stubTheme(): Theme {
  return {
    fg: (_color: string, text: string) => text,
    bg: (_color: string, text: string) => text,
    bold: (text: string) => text,
    colors: new Proxy({} as Record<string, unknown>, { get: () => SELECTED_BG }),
    getBgAnsi: () => `${String.fromCharCode(27)}[48;5;236m`,
  } as unknown as Theme;
}

/** Every SGR sequence a theme emits, built from a code point so no control byte sits in the source. */
const SGR = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

/** Drop every SGR sequence, so a test can compare what the reader sees. */
export function stripAnsi(text: string): string {
  return text.replace(SGR, "");
}
