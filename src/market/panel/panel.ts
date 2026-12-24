/**
 * The panel: one overlay over the installed packs, list and detail. It is a plain pi-tui
 * `Component` — the rows come from `PanelDataSource`, the keys from `model.ts`, the lines
 * from `render.ts` — so nothing here writes a pack file or reads one directly.
 *
 * @author mystery4f <40482524+mystery4f@users.noreply.github.com>
 */

import type { Theme } from "@earendil-works/pi-coding-agent";
import { type Component, type TUI, truncateToWidth } from "@earendil-works/pi-tui";
import { log } from "../log.ts";
import {
  type InstallDraft,
  initialState,
  type PanelEffect,
  type PanelRow,
  type PanelState,
  reconcile,
  reduceKey,
  scrollToSelection,
} from "./model.ts";
import {
  contentWidth,
  detailBodyLines,
  detailWindow,
  type PackDetail,
  renderDetail,
  renderInstall,
  renderList,
  rowsPerWindow,
} from "./render.ts";
import type { PanelDataSource } from "./source.ts";

/** Refresh period; an install from another session should show up without a reopen. */
const REFRESH_MS = 3000;

export interface MarketPanelOptions {
  readonly tui: Pick<TUI, "requestRender" | "setFocus">;
  readonly theme: Theme;
  /** Called once when the panel should close; pi then disposes the component. */
  readonly done: () => void;
  readonly source: PanelDataSource;
  /** Terminal height at draw time; the overlay shrinks, the terminal does not. */
  readonly height?: () => number;
  /** Refresh period in milliseconds; 0 disables the tick, letting tests drive refreshes. */
  readonly refreshMs?: number;
}

export class MarketPanel implements Component {
  private readonly tui: Pick<TUI, "requestRender" | "setFocus">;
  private readonly theme: Theme;
  private readonly done: () => void;
  private readonly source: PanelDataSource;
  private readonly height: () => number;
  private readonly timer: ReturnType<typeof setInterval> | undefined;

  private state: PanelState = initialState([]);
  private detail: PackDetail | undefined;
  private notice: string | undefined;
  /** Width of the last frame, so the parts that are not rows cut against the same edge. */
  private width = 80;
  /** Lines the last frame drew, for the visible-row window. */
  private frameHeight = 24;
  /** Serialises async work so a keypress never races the refresh it started. */
  private pending: Promise<void> = Promise.resolve();

  /** Set once a verb has really changed the market, so the caller knows to reload once. */
  private mutated = false;
  /** pi hands the keyboard only to the component it focused, so the panel claims it once. */
  private ownsFocus = false;
  /** Set once the overlay has been closed, so a late async result cannot draw or close twice. */
  private closed = false;
  constructor(options: MarketPanelOptions) {
    this.tui = options.tui;
    this.theme = options.theme;
    this.done = options.done;
    this.source = options.source;
    this.height = options.height ?? (() => 24);
    const refreshMs = options.refreshMs ?? REFRESH_MS;
    if (refreshMs > 0) {
      this.timer = setInterval(() => {
        this.enqueue(async () => {
          await this.reload();
          this.paint();
        });
      }, refreshMs);
      // Never hold the process open just because the panel is watching the directory.
      this.timer.unref?.();
    }
    this.enqueue(async () => {
      await this.reload();
      this.paint();
    });
  }

  /** Resolves once every queued action has finished; a seam for deterministic tests. */
  settle(): Promise<void> {
    return this.pending;
  }

  /** True once a verb has changed the market on disk; the command reloads the session on it. */
  get changed(): boolean {
    return this.mutated;
  }

  /** Stop the tick and close the overlay; `dispose` is what pi calls on the component. */
  dispose(): void {
    if (this.timer !== undefined) clearInterval(this.timer);
  }

  invalidate(): void {
    this.paint();
  }

  handleInput(data: string): void {
    if (this.closed) return;
    const step = reduceKey(this.state, data);
    this.state = step.state;
    if (step.effect.kind === "close") {
      this.close();
      return;
    }
    if (step.effect.kind === "update") this.notice = `Updating ${step.effect.slug}…`;
    if (step.effect.kind === "updateAll") this.notice = "Updating all packs…";
    this.paint();
    if (step.effect.kind === "none") return;
    this.enqueue(() => this.run(step.effect));
    this.paint();
  }

  render(width: number): string[] {
    this.width = Math.max(20, width);
    this.frameHeight = Math.max(8, this.height());
    this.claimFocus();
    if (this.state.install !== undefined) return this.installLines();
    return this.state.mode === "detail" ? this.detailLines() : this.listLines();
  }

  /** The install page: the draft the keys fill in, framed like the list. */
  private installLines(): string[] {
    const draft: InstallDraft | undefined = this.state.install;
    if (draft === undefined) return this.listLines();
    const inner = contentWidth(this.width);
    return renderInstall(this.theme, draft, this.width, this.frameHeight, this.notes(inner));
  }

  /** Row lines, with the notice and the confirmation prompt handed to the frame. */
  private listLines(): string[] {
    const inner = contentWidth(this.width);
    const notes = this.notes(inner);
    this.state = scrollToSelection(
      this.state,
      rowsPerWindow(inner, this.frameHeight, notes.length),
    );
    return renderList(this.theme, this.state, this.width, this.frameHeight, notes);
  }

  private detailLines(): string[] {
    const inner = contentWidth(this.width);
    const row = this.detailRow();
    const detail = this.detail;
    if (row === undefined || detail === undefined) {
      return renderList(this.theme, this.state, this.width, this.frameHeight, this.notes(inner));
    }
    // Clamp the scroll against the body about to be drawn, so a reload that shortened the page
    // cannot leave it sitting past its end.
    const window = detailWindow(this.frameHeight);
    const scrollable = Math.max(0, detailBodyLines(this.theme, row, detail, inner).length - 1);
    const top = Math.min(this.state.detailTop, Math.max(0, scrollable - window));
    if (top !== this.state.detailTop) this.state = { ...this.state, detailTop: top };
    return renderDetail(
      this.theme,
      row,
      detail,
      this.width,
      { top, height: this.frameHeight },
      this.notes(inner),
    );
  }

  /** The notice and the pending removal, one frame line per source line above the footer. */
  private notes(inner: number): string[] {
    const extra: string[] = [];
    const cut = (text: string): string => truncateToWidth(text, inner, "…", false);
    if (this.state.confirming !== undefined) {
      extra.push(this.theme.fg("warning", cut(`remove ${this.state.confirming}?`)));
    }
    if (this.notice !== undefined) {
      for (const line of this.notice.split("\n")) {
        extra.push(this.theme.fg("dim", cut(line)));
      }
    }
    return extra;
  }

  private detailRow(): PanelRow | undefined {
    const id = this.state.detailId;
    if (id === undefined) return undefined;
    return this.state.rows.find((row) => row.slug === id);
  }

  private paint(): void {
    if (this.closed) return;
    this.tui.requestRender();
  }

  /** Close once, immediately: an in-flight update must never hold the overlay open. */
  private close(): void {
    if (this.closed) return;
    this.closed = true;
    log.info("panel close", {});
    this.dispose();
    this.done();
  }

  /**
   * pi focuses an overlay only when it is already visible when the overlay is shown, so a panel
   * created before its first frame can sit on screen while the editor keeps the keyboard. Claim
   * focus again on every frame; a no-op once we hold it.
   */
  private claimFocus(): void {
    if (this.ownsFocus) return;
    this.ownsFocus = true;
    this.tui.setFocus(this);
  }

  private enqueue(work: () => Promise<void>): void {
    this.pending = this.pending.then(work).catch((error: unknown) => {
      this.notice = (error as Error).message;
    });
  }

  private async reload(): Promise<void> {
    const rows = await this.source.list();
    const next = reconcile(this.state, rows);
    // The open detail rereads its manifest: an update from another session should show.
    this.state = next;
    if (next.mode === "detail" && next.detailId !== undefined) {
      this.detail = await this.source.detail(next.detailId);
    }
  }

  private async run(effect: PanelEffect): Promise<void> {
    switch (effect.kind) {
      case "close":
        this.close();
        return;
      case "open":
        this.detail = await this.source.detail(effect.slug);
        this.paint();
        return;
      case "update":
        await this.act(() => this.source.update(effect.slug), {
          logEvent: "panel update",
          logFields: { slug: effect.slug },
        });
        return;
      case "toggle":
        await this.act(() => this.source.toggle(effect.slug, effect.enabled));
        return;
      case "remove":
        await this.act(() => this.source.remove(effect.slug), { backToList: "list" });
        return;
      case "updateAll":
        await this.act(() => this.source.updateAll(), {
          logEvent: "panel update",
          logFields: { all: true },
        });
        return;
      case "install":
        await this.act(() => this.source.install(effect.source, effect.prefix));
        return;
      default:
        return;
    }
  }

  /** Run one change, say what it did, and reload so the row tells the truth again. */
  private async act(
    change: () => Promise<string>,
    options: {
      backToList?: "list";
      logEvent?: string;
      logFields?: Record<string, unknown>;
    } = {},
  ): Promise<void> {
    const fields = options.logFields ?? {};
    if (options.logEvent !== undefined) log.info(`${options.logEvent} start`, fields);
    try {
      this.notice = await change();
      this.mutated = true;
      if (options.logEvent !== undefined)
        log.info(`${options.logEvent} end`, { ...fields, ok: true });
      this.paint();
    } catch (error) {
      this.notice = (error as Error).message;
      if (options.logEvent !== undefined)
        log.warn(`${options.logEvent} end`, { ...fields, ok: false, message: this.notice });
      this.paint();
      return;
    }
    if (options.backToList === "list") {
      this.state = { ...this.state, mode: "list", detailId: undefined };
    }
    await this.reload();
    this.paint();
  }
}

/** Build the panel for one `/market panel`; exported for the command and for tests. */
export function marketPanel(options: MarketPanelOptions): MarketPanel {
  return new MarketPanel(options);
}
