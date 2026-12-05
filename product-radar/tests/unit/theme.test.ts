import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseTheme, THEME_PAGE_COLOR } from "@/lib/theme";

const css = readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8");

function tokens(block: string): Record<string, string> {
  return Object.fromEntries([...block.matchAll(/--color-([a-z-]+):\s*(#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
}
function blockAfter(marker: string): string {
  const start = css.indexOf(marker);
  expect(start, marker).toBeGreaterThan(-1);
  return css.slice(start, css.indexOf("}", start));
}

const dark = tokens(blockAfter("@theme {"));
const light = tokens(blockAfter(':root[data-theme="light"] {'));
const lightAuto = tokens(blockAfter(":root:not([data-theme]) {"));

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("light and dark themes", () => {
  it("re-derives every colour token of the dark theme in the light theme", () => {
    expect(Object.keys(dark).length).toBeGreaterThan(15);
    expect(Object.keys(light).sort()).toEqual(Object.keys(dark).sort());
  });

  it("uses the same light values for the explicit choice and the system preference", () => {
    expect(lightAuto).toEqual(light);
  });

  it("keeps theme-color in sync with the page colour", () => {
    expect(THEME_PAGE_COLOR.dark).toBe(dark.page);
    expect(THEME_PAGE_COLOR.light).toBe(light.page);
  });

  it("never uses pure white or pure black as a colour token", () => {
    for (const value of [...Object.values(dark), ...Object.values(light)]) expect(["#ffffff", "#000000"]).not.toContain(value);
  });

  it("holds the light theme's contrast pairings (4.5:1 text, 3:1 field edges)", () => {
    for (const ink of ["text", "muted", "faint", "link", "accent", "accent-strong", "positive", "warning", "danger"]) {
      for (const ground of ["page", "surface", "raised"]) expect(contrast(light[ink], light[ground]), `${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5);
    }
    for (const [ink, ground] of [["accent-ink", "accent"], ["accent-ink", "accent-strong"], ["accent-strong", "accent-soft"], ["positive", "positive-soft"], ["warning", "warning-soft"], ["danger", "danger-soft"]]) {
      expect(contrast(light[ink], light[ground]), `${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5);
    }
    for (const theme of [dark, light]) {
      for (const ground of ["page", "surface", "raised"]) expect(contrast(theme.field, theme[ground]), `field on ${ground}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("accepts only a known stored choice", () => {
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme("blue")).toBeNull();
    expect(parseTheme(undefined)).toBeNull();
  });
});
