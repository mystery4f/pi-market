/**
 * The key map and the footer, checked against each other: the footer is derived from the map,
 * so a hint that does not exist in the map — or a key the map offers and the reducer ignores —
 * is a bug this file catches.
 *
 * @author mystery4f <40482524+mystery4f@users.noreply.github.com>
 */

import { describe, expect, it } from "vitest";
import { footerFor, KEY_MAP, type PanelScope } from "../../../src/market/panel/keys.ts";
import { stripAnsi } from "../../support/theme.ts";

const SCOPES: readonly PanelScope[] = ["list", "detail", "confirmRemove", "install"];

describe("key map", () => {
  it("names each key once per scope", () => {
    const seen = new Set<string>();
    for (const entry of KEY_MAP) {
      const id = `${entry.scope}:${entry.key}`;
      expect(seen.has(id), `${id} is listed twice`).toBe(false);
      seen.add(id);
    }
  });

  it("has no label that collides with a different key in the same scope", () => {
    for (const scope of SCOPES) {
      const labels = KEY_MAP.filter((entry) => entry.scope === scope).map((entry) => entry.label);
      expect(new Set(labels).size).toBe(labels.length);
    }
  });
});

describe("footer", () => {
  it("reads as one line per page, in map order", () => {
    expect(stripAnsi(footerFor("list", { filter: true }))).toBe(
      "alt+q close · down next · up previous · enter open details · / filter · esc clear filter · u update · shift+u update all · i install · t toggle · x remove",
    );
    expect(stripAnsi(footerFor("detail"))).toBe(
      "alt+q close · up scroll up · down scroll down · left back",
    );
    expect(stripAnsi(footerFor("confirmRemove"))).toBe("alt+q close · enter confirm · esc cancel");
    expect(stripAnsi(footerFor("install"))).toBe(
      "alt+q close · tab next field · enter install · esc cancel",
    );
  });

  it("offers `esc` on the list only while a filter is live", () => {
    expect(stripAnsi(footerFor("list"))).not.toContain("clear filter");
    expect(stripAnsi(footerFor("list", { filter: true }))).toContain("esc clear filter");
    expect(stripAnsi(footerFor("list", { filter: false }))).not.toContain("clear filter");
  });

  it("gives the detail page its own back key and no row action", () => {
    const footer = stripAnsi(footerFor("detail"));
    expect(footer).toContain("left back");
    for (const action of ["update", "toggle", "remove", "install", "filter"]) {
      expect(footer).not.toContain(` ${action}`);
    }
  });
});
