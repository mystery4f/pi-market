/**
 * Drawing: the panel's lines, built from the state and the theme. Nothing here reads the
 * disk, so every layout can be checked at a fixed width.
 *
 * Two rules hold every line together: text is measured and cut as plain text, then coloured —
 * truncating a coloured string cuts an escape sequence — and a selected row paints the whole
 * line's background, because a lone `▸` disappears on a wide terminal.
 *
 * The frame is pi's own dialog shape: `DynamicBorder` above and below, everything drawn inside a
 * `Box` whose background is `customMessageBg`, so the panel reads as an overlay and not as six
 * loose lines on the transcript.
 *
 * @author mystery4f <40482524+mystery4f@users.noreply.github.com>
 */
import { DynamicBorder, type Theme } from "@earendil-works/pi-coding-agent";
import {
  Box,
  type Component,
  colorToRgb,
  truncateToWidth,
  visibleWidth,
} from "@earendil-works/pi-tui";
import { type FooterOptions, footerHints, type PanelScope } from "./keys.ts";

type ThemeColor = keyof Theme["colors"];

import { type InstallDraft, type PanelRow, type PanelState, visibleRows } from "./model.ts";

/** Cells of background either side of the content inside the card. */
const PADDING_X = 1;
/** Blank background lines above and below the content. */
const PADDING_Y = 1;
/** Lines the card spends outside its content: two borders plus the vertical padding. */
export const CARD_CHROME = 2 + PADDING_Y * 2;
/** Lines the list spends inside the card: title, the gap under it, and the footer. */
const LIST_CHROME = 3;
/** Lines the detail page spends inside the card: the title it keeps fixed, and the footer. */
const DETAIL_CHROME = 2;

/** Cells the content of a card drawn `width` wide may use. */
export function contentWidth(width: number): number {
  return Math.max(1, width - PADDING_X * 2);
}

/** Pad plain or already-coloured text to `width` cells; the caller guarantees it fits. */
function padTo(text: string, width: number): string {
  const used = visibleWidth(text);
  if (used >= width) return text;
  return text + " ".repeat(width - used);
}

/** Cut plain text to `width` cells; nothing coloured is ever passed through here. */
function cut(text: string, width: number): string {
  return truncateToWidth(text, width, "…", false);
}

/** A count in two columns, so a list of packs lines up on the numbers. */
function count(value: number): string {
  return String(value).padStart(2);
}

/**
 * Which columns a frame keeps, decided in one place: the meta line first, then the pin, then
 * the count wording. The slug and the on/off state are never among the candidates.
 */
export interface PanelLayout {
  /** Cells the slug may take. */
  nameWidth: number;
  /** The adapter/commit line under a row. */
  showMeta: boolean;
  showPin: boolean;
  /** The full `N skills N prompts` wording; narrower frames fall back to `N/N`. */
  fullCounts: boolean;
}

export function layoutFor(width: number): PanelLayout {
  if (width >= 96)
    return { nameWidth: Math.min(34, width - 34), showMeta: true, showPin: true, fullCounts: true };
  if (width >= 70) return { nameWidth: 28, showMeta: true, showPin: false, fullCounts: true };
  if (width >= 50) return { nameWidth: 22, showMeta: true, showPin: false, fullCounts: false };
  return {
    nameWidth: Math.max(8, Math.min(18, width - 14)),
    showMeta: false,
    showPin: false,
    fullCounts: false,
  };
}

/** How many rows a frame of `height` lines holds; the scroll and the draw must agree on it. */
export function rowsPerWindow(width: number, height: number): number {
  const perRow = layoutFor(width).showMeta ? 2 : 1;
  const room = Math.max(1, height - CARD_CHROME - LIST_CHROME);
  return Math.max(1, Math.floor(room / perRow));
}

/** The tallest body window a detail frame of `height` lines offers. */
export function detailWindow(height: number): number {
  return Math.max(1, height - CARD_CHROME - DETAIL_CHROME);
}

/** The narrowest count wording that still fits `room` cells, or nothing when even that does not. */
function countsFor(row: PanelRow, room: number, full: boolean): string {
  const candidates = full
    ? [
        `${count(row.skills)} skills ${count(row.prompts)} prompts`,
        `${row.skills} skills ${row.prompts} prompts`,
        `${row.skills}/${row.prompts}`,
      ]
    : [`${row.skills}/${row.prompts}`, `${row.skills}s${row.prompts}p`];
  return candidates.find((text) => text.length <= room) ?? "";
}

/**
 * One pack: the identifier line, plus a meta line while the frame has room for one. The state
 * tag (`off`) rides on whichever line survives, so a disabled pack never reads as a normal one.
 */
export function renderRow(theme: Theme, row: PanelRow, selected: boolean, width: number): string[] {
  const layout = layoutFor(width);
  const name = cut(row.slug, layout.nameWidth);
  // A frame too narrow for the meta line would otherwise hide the state, so `off` moves up here.
  const tag = layout.showMeta || row.enabled ? "" : " off";
  const room = width - 2 - visibleWidth(name) - tag.length - 1;
  const counts = room > 0 ? countsFor(row, room, layout.fullCounts) : "";
  const lines = [headLine(theme, { selected, width, name, counts, tag })];
  if (layout.showMeta) lines.push(metaLine(theme, row, selected, width, layout));
  return lines;
}

/** The columns of the identifier line; one object keeps a narrow frame's tag from crowding it. */
interface HeadFields {
  readonly selected: boolean;
  readonly width: number;
  readonly name: string;
  readonly counts: string;
  readonly tag: string;
}

/** The identifier line: the cursor, the slug, and the counts when the frame leaves room. */
function headLine(theme: Theme, fields: HeadFields): string {
  const cursor = fields.selected ? "▸" : " ";
  const slug = fields.selected ? theme.bold(theme.fg("accent", fields.name)) : fields.name;
  const counts = fields.counts.length === 0 ? "" : ` ${theme.fg("muted", fields.counts)}`;
  const tag = fields.tag.length === 0 ? "" : ` ${theme.fg("warning", fields.tag.trim())}`;
  return painted(theme, `${cursor} ${slug}${counts}${tag}`, fields.selected, fields.width);
}

/** The line under a row: adapter and commit, plus the pin and the `off` tag when they apply. */
function metaLine(
  theme: Theme,
  row: PanelRow,
  selected: boolean,
  width: number,
  layout: PanelLayout,
): string {
  const commit = row.commit.slice(0, 7);
  const pinned =
    layout.showPin && row.pin !== undefined
      ? ` ${theme.fg("dim", `pinned@${row.pin.slice(0, 7)}`)}`
      : "";
  const off = row.enabled ? "" : ` ${theme.fg("warning", "off")}`;
  const text = `${theme.fg("dim", `  ${row.adapter} ${commit}`)}${pinned}${off}`;
  return painted(theme, text, selected, width);
}

/**
 * The token for the selection: whichever of `selectedBg` and `toolPendingBg` sits further from the
 * card's own background, measured per channel. Both are near-invisible on a light theme's card, so
 * `renderRow` also bolds the slug — the fill is a hint, the weight is the guarantee.
 */
export function selectionToken(theme: Theme): "selectedBg" | "toolPendingBg" {
  const card = colorToRgb(theme.colors.customMessageBg);
  const distance = (token: ThemeColor): number => {
    const { r, g, b } = colorToRgb(theme.colors[token]);
    return Math.abs(r - card.r) + Math.abs(g - card.g) + Math.abs(b - card.b);
  };
  return distance("selectedBg") >= distance("toolPendingBg") ? "selectedBg" : "toolPendingBg";
}

/**
 * Pad a row to the full width and give it the selection background. The padding has to come
 * before the background: a highlight that stops at the text is invisible on a wide terminal.
 */
function painted(theme: Theme, text: string, selected: boolean, width: number): string {
  const padded = padTo(text, width);
  return selected ? theme.bg(selectionToken(theme), padded) : padded;
}

/** The line above the rows: the panel's name, how many packs, and the live filter. */
export function renderHeader(theme: Theme, state: PanelState, width: number): string {
  const shown = visibleRows(state).length;
  const total = state.rows.length;
  const counts =
    state.filter.length === 0
      ? `${String(total)} ${total === 1 ? "pack" : "packs"}`
      : `${String(shown)}/${String(total)} packs`;
  const live = state.searching ? `/${state.filter}█` : "";
  const plain = ["▌ pi-market", counts, live].filter(Boolean).join("  ");
  if (visibleWidth(plain) > width) return theme.fg("accent", cut("▌ pi-market", width));
  const head = `${theme.bold(theme.fg("accent", "▌ pi-market"))}  ${theme.fg("muted", counts)}`;
  return live.length === 0 ? head : `${head}  ${theme.fg("accent", live)}`;
}

/**
 * The footer at `width`: hints are added whole and the rest is dropped behind an ellipsis, so a
 * narrow frame never ends on half a key ("i …") or on a key whose meaning was cut away.
 */
function footerLine(
  theme: Theme,
  scope: PanelScope,
  options: FooterOptions,
  width: number,
): string {
  const separator = theme.fg("muted", " · ");
  let out = "";
  for (const hint of footerHints(scope, options)) {
    const next = out.length === 0 ? hint : `${out}${separator}${hint}`;
    if (visibleWidth(next) > width - 2) return out.length === 0 ? cut(hint, width) : `${out} …`;
    out = next;
  }
  return out;
}

/** The empty state and the "filter matched nothing" state read differently on purpose. */
export function renderEmpty(theme: Theme, state: PanelState): string[] {
  if (state.rows.length === 0) {
    return [
      theme.fg("muted", "No packs installed."),
      theme.fg(
        "dim",
        "Ask the agent to run market_install, or type /market install <source> --prefix pm.",
      ),
    ];
  }
  return [
    theme.fg("warning", `No pack matches "${state.filter}".`),
    theme.fg("dim", "esc clears the filter."),
  ];
}

/**
 * The card background. `theme.bg()` ends every run with `\x1b[49m`, so an inner background (the
 * selected row) would cancel the card's own for the rest of the line; re-asserting it after each
 * reset keeps the panel one surface without touching the row's colour.
 */
function cardBg(theme: Theme): (text: string) => string {
  const start = theme.getBgAnsi("customMessageBg");
  return (text: string) => `${start}${text.split("\x1b[49m").join(`\x1b[49m${start}`)}\x1b[49m`;
}

/**
 * One pre-drawn line as a component. pi-tui's `Text` renders nothing for a blank string, and the
 * frame needs its gaps, so the lines are handed over as they are.
 */
function fixedLine(text: string): Component {
  return { render: () => [text], invalidate: () => undefined };
}

/**
 * Wrap content in the dialog frame: a bright border, the content on the card background, and a
 * plain border below. A frame taller than the content is padded with background, never cropped.
 */
export function card(
  theme: Theme,
  content: readonly string[],
  width: number,
  height: number,
): string[] {
  // The card hugs its content: a one-pack market on a tall terminal is a short dialog, not a
  // mostly empty screen. `height` is the ceiling the overlay allows, and the scroll windows are
  // computed against it, so nothing here can hide a row.
  const room = Math.min(Math.max(1, height - CARD_CHROME), content.length);
  const fitted = content.slice(0, room);
  const box = new Box(PADDING_X, PADDING_Y, cardBg(theme));
  box.addChild(new DynamicBorder((text: string) => theme.fg("border", text)));
  for (const line of fitted) box.addChild(fixedLine(line));
  box.addChild(new DynamicBorder((text: string) => theme.fg("border", text)));
  return box.render(width);
}

/** The list page: header, as many rows as fit, `notes` above the footer, all inside the frame. */
/**
 * The install page: a source and a prefix, the field the keys type into marked with a cursor,
 * and the footer naming the two keys that finish it. Nothing here reaches the network.
 */
export function renderInstall(
  theme: Theme,
  draft: InstallDraft,
  width: number,
  height: number,
  notes: readonly string[] = [],
): string[] {
  const inner = contentWidth(width);
  const labelWidth = 9;
  const field = (name: "source" | "prefix", value: string): string => {
    const active = draft.field === name;
    const label = padTo(name, labelWidth);
    const shown = value.length === 0 && !active ? theme.fg("dim", "required") : value;
    const cursor = active ? theme.fg("accent", "█") : "";
    const head = active ? theme.fg("accent", theme.bold(label)) : theme.fg("muted", label);
    return `${head}${cut(`${shown}${cursor}`, Math.max(1, inner - labelWidth))}`;
  };
  const lines = [
    `${theme.fg("accent", theme.bold("▌ pi-market"))}  ${theme.fg("muted", "install a pack")}`,
    "",
    field("source", draft.source),
    field("prefix", draft.prefix),
    "",
    ...notes.map((note) => cut(note, inner)),
    footerLine(theme, "install", {}, inner),
  ];
  return card(theme, lines, width, height);
}

export function renderList(
  theme: Theme,
  state: PanelState,
  width: number,
  height: number,
  notes: readonly string[] = [],
): string[] {
  const inner = contentWidth(width);
  const lines = [renderHeader(theme, state, inner), ""];
  const shown = visibleRows(state);
  if (shown.length === 0) {
    lines.push(...renderEmpty(theme, state));
  } else {
    const room = rowsPerWindow(inner, height);
    for (const row of shown.slice(state.top, state.top + room)) {
      lines.push(...renderRow(theme, row, row.slug === state.selectedId, inner));
    }
  }
  lines.push("");
  for (const note of notes) lines.push(cut(note, inner));
  const scope: PanelScope = state.confirming === undefined ? "list" : "confirmRemove";
  lines.push(footerLine(theme, scope, { filter: state.filter.length > 0 }, inner));
  return card(theme, lines, width, height);
}

/** One entry of the artefact list: a plain line plus the label it starts with, if any. */
interface WrappedLine {
  label?: string;
  body: string;
}

/** Wrap a comma-joined list to `width`, indenting continuations under the label. */
function wrapItems(label: string, items: readonly string[], width: number): WrappedLine[] {
  const indent = label.length + 2;
  if (items.length === 0) return [{ label, body: "none" }];
  const out: WrappedLine[] = [];
  let body = "";
  let first = true;
  for (const [index, item] of items.entries()) {
    const piece = `${item}${index === items.length - 1 ? "" : ","}`;
    const used = indent + body.length;
    if (body.length > 0 && used + piece.length + 1 > width) {
      out.push(first ? { label, body } : { body });
      first = false;
      body = "";
    }
    body += piece;
  }
  out.push(first ? { label, body } : { body });
  return out;
}

/** Turn an entry into a line: the label muted, the body plain, the whole thing inside `width`. */
function wrappedLine(theme: Theme, entry: WrappedLine, width: number): string {
  const indent = entry.label === undefined ? 0 : entry.label.length + 2;
  const body = cut(entry.body, Math.max(1, width - indent));
  if (entry.label === undefined) return `${" ".repeat(indent)}${body}`;
  return `${theme.fg("muted", entry.label)}  ${theme.fg("dim", body)}`;
}

/** What a pack converted: the artefact names, read from the generated tree on each visit. */
export interface PackDetail {
  source: string;
  adapter: string;
  prefix: string;
  commit: string;
  ref?: string;
  pin?: string;
  installedAt: string;
  updatedAt: string;
  skills: readonly string[];
  prompts: readonly string[];
}

/**
 * The scrollable part of the detail page: the registry record plus the artefact names read
 * from the generated tree. The rows are read-only on purpose — the pack is changed by the
 * list's actions, and a page that could also change it would be a second writer of the registry.
 */
export function detailBodyLines(
  theme: Theme,
  row: PanelRow,
  detail: PackDetail,
  width: number,
): string[] {
  const labelWidth = 11;
  const field = (label: string, value: string): string =>
    `${theme.fg("muted", padTo(label, labelWidth))}${cut(value, Math.max(1, width - labelWidth))}`;
  const state = row.enabled ? theme.fg("success", "enabled") : theme.fg("warning", "disabled");
  const lines: string[] = [
    `${theme.fg("accent", theme.bold(row.slug))} ${state}`,
    "",
    field("source", row.source),
    field("prefix", detail.prefix),
    field("adapter", row.adapter),
    field("commit", row.commit.slice(0, 10)),
  ];
  if (row.pin !== undefined) lines.push(field("pin", row.pin.slice(0, 7)));
  lines.push(field("installed", detail.installedAt));
  lines.push(field("updated", row.updatedAt));
  lines.push("");
  for (const entry of wrapItems("skills", detail.skills, width)) {
    lines.push(wrappedLine(theme, entry, width));
  }
  for (const entry of wrapItems("prompts", detail.prompts, width)) {
    lines.push(wrappedLine(theme, entry, width));
  }
  return lines;
}

/** Where a detail page is scrolled to, and how tall the page is; the host clamps the top. */
export interface DetailViewport {
  top: number;
  height: number;
}

/**
 * The detail page: the title stays, the body scrolls under it, `notes` and the footer stay at the
 * bottom. The title, the notes and the footer are outside the scrolling window, so a long page
 * never pushes them off.
 */
export function renderDetail(
  theme: Theme,
  row: PanelRow,
  detail: PackDetail,
  width: number,
  viewport: DetailViewport,
  notes: readonly string[] = [],
): string[] {
  const inner = contentWidth(width);
  const body = detailBodyLines(theme, row, detail, inner);
  const [title = "", ...rest] = body;
  const window = Math.max(1, viewport.height - CARD_CHROME - DETAIL_CHROME - notes.length);
  const top = Math.min(Math.max(0, viewport.top), Math.max(0, rest.length - window));
  const shown = rest.slice(top, top + window);
  const footer = footerLine(theme, "detail", {}, inner);
  const tail = [...notes.map((note) => cut(note, inner)), footer];
  return card(theme, [title, ...shown, ...tail], width, viewport.height);
}
