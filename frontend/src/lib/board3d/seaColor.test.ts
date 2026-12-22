import { expect, test } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PAGE_BLUE_HEX, hexToLinear } from "./seaColor";

test("the page colour is the token index.css declares", () => {
  // Read the stylesheet so the page and the sea cannot drift apart.
  // process.cwd() is the frontend root under vitest; import.meta.url is a
  // transformed module URL there, not a file: one.
  const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");
  const bg = css.match(/--background:\s*(#[0-9a-fA-F]{6})\s*;/);
  expect(bg, "--background hex literal in index.css").toBeTruthy();
  expect(PAGE_BLUE_HEX.toLowerCase()).toBe(bg![1].toLowerCase());
});

test("hexToLinear uses the real sRGB curve, not a 2.2 power", () => {
  // This red channel is in the linear segment, where the 2.2 approximation is
  // off by nearly a third.
  const [r, g, b] = hexToLinear("#1159c1");
  expect(r).toBeCloseTo(0.005605, 5);
  expect(g).toBeCloseTo(0.099899, 5);
  expect(b).toBeCloseTo(0.533276, 5);
  // The naive 2.2 power would give ~0.0035 here; assert we are not that.
  expect(r).toBeGreaterThan((17 / 255) ** 2.2);
});

test("black and white survive the round trip", () => {
  expect(hexToLinear("#000000")).toEqual([0, 0, 0]);
  const w = hexToLinear("#ffffff");
  for (const c of w) expect(c).toBeCloseTo(1, 6);
});
