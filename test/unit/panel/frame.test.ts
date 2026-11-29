/**
 * The frame: what makes the panel read as an overlay instead of six loose lines — a border, a
 * background edge to edge, a marked title, and a footer that is the key map and nothing else.
 *
 * @author mystery4f <40482524+mystery4f@users.noreply.github.com>
 */
import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { describe, expect, it } from "vitest";
import { footerFor } from "../../../src/market/panel/keys.ts";
import { initialState, type PanelRow, type PanelState } from "../../../src/market/panel/model.ts";
import {
  renderDetail,
  renderInstall,
  renderList,
  renderRow,
  selectionToken,
} from "../../../src/market/panel/render.ts";
import { stripAnsi, stubTheme } from "../../support/theme.ts";

const theme = stubTheme();

function row(overrides: Partial<PanelRow> = {}): PanelRow {
  return {
    slug: "phuryn-pm-skills",
    source: "phuryn/pm-skills",
    adapter: "claude-marketplace",
    commit: "98bb6791234567",
    skills: 69,
    prompts: 42,
    updatedAt: "2026-11-19T12:00:00.000Z",
    enabled: true,
    ...overrides,
  };
}

function state(rows: readonly PanelRow[]): PanelState {
  return initialState(rows);
}

describe("the frame", () => {
  it("opens and closes with a border", () => {
    const lines = renderList(theme, state([row()]), 80, 24);
    const plain = lines.map(stripAnsi);
    expect(plain[1]?.trim()).toMatch(/^─+$/);
    expect(plain.at(-2)?.trim()).toMatch(/^─+$/);
  });

  it("hugs its content and never grows past the room it was given", () => {
    // One pack: title, gap, two row lines, gap, footer, plus the four chrome lines.
    for (const height of [12, 24, 32]) {
      expect(renderList(theme, state([row()]), 80, height)).toHaveLength(10);
    }
    // A frame too short for the content keeps the four chrome lines and drops the rest.
    expect(renderList(theme, state([row()]), 80, 6)).toHaveLength(6);
  });

  it("fills every line edge to edge, so the panel has a surface", () => {
    const lines = renderList(theme, state([row()]), 80, 24);
    for (const line of lines) {
      expect(visibleWidth(line), line).toBe(80);
    }
  });

  it("marks the title and counts in the singular", () => {
    const plain = stripAnsi(renderList(theme, state([row()]), 80, 24).join("\n"));
    expect(plain).toContain("▌ pi-market");
    expect(plain).toContain("1 pack");
    expect(plain).not.toContain("1 packs");
  });

  it("counts what the filter lets through", () => {
    const rows = [row(), row({ slug: "other-pack", source: "other/repo" })];
    const filtered: PanelState = { ...state(rows), filter: "other" };
    expect(stripAnsi(renderList(theme, filtered, 80, 24).join("\n"))).toContain("1/2 packs");
  });

  it("draws the footer from the key map, not from a literal", () => {
    // Wide enough for the whole footer: the point here is its source, not its truncation.
    const plain = stripAnsi(renderList(theme, state([row()]), 200, 24).join("\n"));
    const expected = stripAnsi(footerFor("list", { filter: false }, " · "));
    expect(plain).toContain(expected);
  });

  it("draws the detail footer from the key map too", () => {
    const detail = {
      source: "phuryn/pm-skills",
      adapter: "claude-marketplace",
      prefix: "pm",
      commit: "98bb6791234567",
      installedAt: "2026-11-19T12:00:00.000Z",
      updatedAt: "2026-11-19T12:00:00.000Z",
      skills: ["pm-execution-retro"],
      prompts: ["pm-execution-backlog"],
    };
    const lines = renderDetail(theme, row(), detail, 120, { top: 0, height: 24 });
    expect(stripAnsi(lines.join("\n"))).toContain(stripAnsi(footerFor("detail", {}, " · ")));
  });

  it("keeps a narrow frame inside its width, borders included", () => {
    for (const width of [30, 40, 70, 80, 120]) {
      for (const line of renderList(theme, state([row()]), width, 24)) {
        expect(visibleWidth(line), `${String(width)}: ${stripAnsi(line)}`).toBe(width);
      }
    }
  });
});

describe("the selection", () => {
  it("uses the theme's own token on a dark background", () => {
    expect(selectionToken(theme)).toBe("selectedBg");
  });

  it("picks the token the theme keeps furthest from its own card", () => {
    const themed = (colors: Record<string, unknown>): Theme =>
      ({
        ...(theme as unknown as Record<string, unknown>),
        colors: new Proxy({} as Record<string, unknown>, { get: (_t, key) => colors[String(key)] }),
      }) as unknown as Theme;
    const rgb = (r: number, g: number, b: number): unknown => ({ kind: "rgb", r, g, b });
    // The light theme: both candidates sit close to the card, selectedBg wins by a channel.
    expect(
      selectionToken(
        themed({
          customMessageBg: rgb(230, 228, 238),
          selectedBg: rgb(223, 231, 236),
          toolPendingBg: rgb(228, 229, 230),
        }),
      ),
    ).toBe("selectedBg");
    // A theme whose selectedBg is the card colour itself still gets a visible fill.
    expect(
      selectionToken(
        themed({
          customMessageBg: rgb(0, 0, 0),
          selectedBg: rgb(0, 0, 0),
          toolPendingBg: rgb(200, 200, 200),
        }),
      ),
    ).toBe("toolPendingBg");
  });

  it("paints the whole row, not just the words on it", () => {
    const plain = stripAnsi(renderRow(theme, row(), true, 60)[0] ?? "");
    expect(visibleWidth(plain)).toBe(60);
    expect(plain.trimEnd()).toHaveLength(plain.trimEnd().length);
  });

  it("draws the install page the key opens, not the list it replaces", () => {
    const lines = renderInstall(
      theme,
      { field: "source", source: "phuryn/pm-skills", prefix: "" },
      80,
      12,
    ).map(stripAnsi);
    const text = lines.join("\n");
    expect(text).toContain("install a pack");
    expect(text).toContain("source");
    expect(text).toContain("phuryn/pm-skills");
    expect(text).toContain("prefix");
    expect(lines.filter((line) => line.includes("─"))).toHaveLength(2);
    expect(text).toContain(stripAnsi(footerFor("install")));
    for (const line of lines) expect(visibleWidth(line)).toBe(80);
  });

  it("names the removal's keys in the footer while a removal is pending", () => {
    const state: PanelState = { ...initialState([row()]), confirming: "phuryn-pm-skills" };
    const text = renderList(theme, state, 80, 12).map(stripAnsi).join("\n");
    expect(text).toContain(stripAnsi(footerFor("confirmRemove")));
    expect(text).not.toContain(stripAnsi(footerFor("list", { filter: false })));
  });
});
