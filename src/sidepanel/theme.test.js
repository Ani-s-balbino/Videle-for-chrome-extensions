import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(process.cwd(), "src/sidepanel/styles.css"), "utf8");

function luminance(hex) {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const linear = rgb.map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(foreground, background) {
  const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

function variable(block, name) {
  const match = block.match(new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{6})\\s*;`));
  if (!match) throw new Error(`Missing CSS variable --${name}`);
  return match[1];
}

describe("Videle palette contrast", () => {
  const root = css.match(/:root\s*\{([^}]*)\}/)?.[1] ?? "";
  const dark = css.match(/@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([^}]*)\}/)?.[1] ?? "";

  it("keeps light theme action text readable", () => {
    expect(contrast(variable(root, "accent-fg"), variable(root, "accent"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(variable(root, "danger-fg"), variable(root, "danger"))).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps dark theme action text readable", () => {
    expect(contrast(variable(dark, "accent-fg"), variable(dark, "accent"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(variable(dark, "danger-fg"), variable(dark, "danger"))).toBeGreaterThanOrEqual(4.5);
  });
});
