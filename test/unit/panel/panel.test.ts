/**
 * The panel as pi drives it: keys go in, verbs come out, and the frame that is drawn fits.
 *
 * @author mystery4f <40482524+mystery4f@users.noreply.github.com>
 */

import { visibleWidth } from "@earendil-works/pi-tui";
import { describe, expect, it, vi } from "vitest";
import type { PanelRow } from "../../../src/market/panel/model.ts";
import { openMarketPanel, PANEL_WIDGET } from "../../../src/market/panel/open.ts";
import { MarketPanel } from "../../../src/market/panel/panel.ts";
import type { PackDetail } from "../../../src/market/panel/render.ts";
import type { PanelDataSource } from "../../../src/market/panel/source.ts";
import { stripAnsi, stubTheme } from "../../support/theme.ts";

const theme = stubTheme();

const tui = {
  requestRender: () => undefined,
  setFocus: () => undefined,
  terminal: { rows: 24 },
};

const ESC = String.fromCharCode(27);
const ENTER = String.fromCharCode(13);
const DOWN = `${ESC}[B`;
const LEFT = `${ESC}[D`;

function row(overrides: Partial<PanelRow> = {}): PanelRow {
  return {
    slug: "pm-execution",
    source: "phuryn/pm-skills",
    adapter: "claude-marketplace",
    commit: "a1b2c3d4e5f6",
    skills: 2,
    prompts: 2,
    updatedAt: "2026-11-19T12:00:00.000Z",
    enabled: true,
    ...overrides,
  };
}

function detail(): PackDetail {
  return {
    source: "phuryn/pm-skills",
    adapter: "claude-marketplace",
    prefix: "pm",
    commit: "a1b2c3d4e5f6",
    installedAt: "2026-11-19T12:00:00.000Z",
    updatedAt: "2026-11-19T12:00:00.000Z",
    skills: ["pm-execution-retro", "pm-execution-grill"],
    prompts: ["pm-execution-backlog"],
  };
}

/** A source that records which verb ran, so a key can be checked against the call it made. */
function fakeSource(): { source: PanelDataSource; calls: string[] } {
  const calls: string[] = [];
  const source: PanelDataSource = {
    list: async () => [row()],
    detail: async () => detail(),
    update: async (slug) => {
      calls.push(`update:${slug}`);
      return "updated";
    },
    updateAll: async () => {
      calls.push("updateAll");
      return "updated 1 pack";
    },
    toggle: async (slug, enabled) => {
      calls.push(`toggle:${slug}:${String(enabled)}`);
      return "toggled";
    },
    remove: async (slug) => {
      calls.push(`remove:${slug}`);
      return "removed";
    },
    install: async (from, prefix) => {
      calls.push(`install:${from}:${prefix}`);
      return "installed";
    },
  };
  return { source, calls };
}

function panel(source: PanelDataSource, height = 24): MarketPanel {
  return new MarketPanel({
    tui,
    theme,
    done: () => undefined,
    source,
    height: () => height,
    refreshMs: 0,
  });
}

describe("MarketPanel", () => {
  it("runs the verb a key asks for and reports the market as changed", async () => {
    const { source, calls } = fakeSource();
    const subject = panel(source);
    await subject.settle();
    expect(subject.changed).toBe(false);

    subject.handleInput("t");
    await subject.settle();
    expect(calls).toEqual(["toggle:pm-execution:false"]);
    expect(subject.changed).toBe(true);
  });

  it("leaves the market untouched when only the cursor moved", async () => {
    const { source, calls } = fakeSource();
    const subject = panel(source);
    await subject.settle();
    subject.handleInput(DOWN);
    subject.handleInput("j");
    await subject.settle();
    expect(calls).toEqual([]);
    expect(subject.changed).toBe(false);
  });

  it("updates every pack on shift+u and installs from the inline prompt", async () => {
    const { source, calls } = fakeSource();
    const subject = panel(source);
    await subject.settle();

    subject.handleInput("U");
    await subject.settle();
    expect(calls).toEqual(["updateAll"]);

    subject.handleInput("i");
    for (const char of "phuryn/pm-skills\tabc") subject.handleInput(char);
    subject.handleInput(ENTER);
    await subject.settle();
    expect(calls.at(-1)).toBe("install:phuryn/pm-skills:abc");
  });

  it("opens the detail page and scrolls it without leaving the page", async () => {
    const { source, calls } = fakeSource();
    const subject = panel(source, 12);
    await subject.settle();

    subject.handleInput(ENTER);
    await subject.settle();
    const page = stripAnsi(subject.render(70).join("\n"));
    expect(page).toContain("claude-marketplace");
    expect(page).toContain("left back");
    // The body is longer than a twelve-row frame, so the artefact names sit below the
    // window and only scrolling reaches them; a page that never moved fails below.
    let scrolled = 0;
    while (
      scrolled < 20 &&
      !stripAnsi(subject.render(70).join("\n")).includes("pm-execution-retro")
    ) {
      subject.handleInput(DOWN);
      await subject.settle();
      scrolled += 1;
    }
    expect(scrolled).toBeGreaterThan(0);
    expect(stripAnsi(subject.render(70).join("\n"))).toContain("pm-execution-retro");

    subject.handleInput(DOWN);
    subject.handleInput("/");
    await subject.settle();
    expect(calls).toEqual([]);
    subject.handleInput(LEFT);
    await subject.settle();
    expect(stripAnsi(subject.render(70).join("\n"))).toContain("enter open details");
  });

  it("draws inside the frame at every width it is given", async () => {
    const { source } = fakeSource();
    const subject = panel(source);
    await subject.settle();
    for (const width of [30, 40, 70, 80, 120]) {
      for (const line of subject.render(width)) {
        expect(visibleWidth(line), `${String(width)}: ${line}`).toBeLessThanOrEqual(width);
      }
    }
  });

  it("shows an updating notice on the first frame after u and shift+u", async () => {
    const gates: Array<() => void> = [];
    const { source } = fakeSource();
    source.update = async () => {
      await new Promise<void>((resolve) => gates.push(resolve));
      return "updated";
    };
    source.updateAll = async () => {
      await new Promise<void>((resolve) => gates.push(resolve));
      return "updated all";
    };
    const subject = panel(source);
    await subject.settle();

    subject.handleInput("u");
    expect(stripAnsi(subject.render(80).join("\n"))).toContain("Updating pm-execution");
    await new Promise((resolve) => setTimeout(resolve, 0));
    gates.shift()?.();
    await subject.settle();

    subject.handleInput("U");
    expect(stripAnsi(subject.render(80).join("\n"))).toContain("Updating all packs");
    await new Promise((resolve) => setTimeout(resolve, 0));
    gates.shift()?.();
    await subject.settle();
  });

  it("draws a multi-line update result as separate lines without cutting them", async () => {
    const { source } = fakeSource();
    source.updateAll = async () =>
      "phuryn-pm-skills: 98bb679 → aaaaaaa\npank85-aihead-orchestrator: 705c908 → bbbbbbb";
    const subject = panel(source);
    await subject.settle();
    subject.handleInput("U");
    await subject.settle();
    const lines = subject.render(80).map(stripAnsi);
    expect(lines.some((line) => line.includes("phuryn-pm-skills: 98bb679 → aaaaaaa"))).toBe(true);
    expect(
      lines.some((line) => line.includes("pank85-aihead-orchestrator: 705c908 → bbbbbbb")),
    ).toBe(true);
    expect(lines.every((line) => !line.includes("\n"))).toBe(true);
  });

  it("closes on raw ESC+q from every page and while an update is pending", async () => {
    const rawClose = `${ESC}q`;
    for (const page of ["list", "detail", "confirmRemove", "install"] as const) {
      const done = vi.fn();
      const { source } = fakeSource();
      const subject = new MarketPanel({
        tui,
        theme,
        done,
        source,
        height: () => 24,
        refreshMs: 0,
      });
      await subject.settle();
      if (page === "detail") {
        subject.handleInput(ENTER);
        await subject.settle();
      }
      if (page === "confirmRemove") subject.handleInput("x");
      if (page === "install") subject.handleInput("i");
      subject.handleInput(rawClose);
      expect(done, page).toHaveBeenCalledTimes(1);
    }

    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const done = vi.fn();
    const { source } = fakeSource();
    source.update = async () => {
      await gate;
      return "updated";
    };
    const subject = new MarketPanel({
      tui,
      theme,
      done,
      source,
      height: () => 24,
      refreshMs: 0,
    });
    await subject.settle();
    subject.handleInput("u");
    subject.handleInput(rawClose);
    expect(done).toHaveBeenCalledTimes(1);
    release?.();
    await subject.settle();
    expect(done).toHaveBeenCalledTimes(1);
  });
});

describe("openMarketPanel", () => {
  function context(keys: readonly string[]) {
    const setWidget = vi.fn();
    const reload = vi.fn(async () => undefined);
    const ctx = {
      mode: "tui" as const,
      hasUI: true,
      reload,
      ui: {
        setWidget,
        notify: vi.fn(),
        custom: async (
          factory: (tui: unknown, theme: unknown, kb: unknown, done: () => void) => MarketPanel,
        ) => {
          const component = factory(tui, theme, {}, () => undefined);
          await component.settle();
          for (const key of keys) component.handleInput(key);
          await component.settle();
          component.dispose();
        },
      },
    };
    return { ctx, setWidget, reload };
  }

  it("hides the widget while the panel is up and reloads once after a change", async () => {
    const { source, calls } = fakeSource();
    const { ctx, setWidget, reload } = context(["t"]);
    await openMarketPanel(ctx as unknown as Parameters<typeof openMarketPanel>[0], { source });
    expect(setWidget).toHaveBeenCalledWith(PANEL_WIDGET, undefined);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(calls).toEqual(["toggle:pm-execution:false"]);
  });

  it("does not reload a session that only looked at the list", async () => {
    const { ctx, reload } = context([DOWN]);
    await openMarketPanel(ctx as unknown as Parameters<typeof openMarketPanel>[0]);
    expect(reload).not.toHaveBeenCalled();
  });
});
