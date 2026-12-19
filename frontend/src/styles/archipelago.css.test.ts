import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const css = readFileSync(join(__dirname, "archipelago.css"), "utf8");

function token(selector: string, name: string): string | undefined {
  const start = css.indexOf(`\n${selector} {`);
  const block = css.slice(start, css.indexOf("\n}", start));
  return new RegExp(`${name}:\\s*([^;]+);`).exec(block)?.[1];
}

// The cover holds the whole home page until the board draws, so a single
// colour for both themes opens dark mode on a bright blue screen.
test("the home page's loading cover follows the theme", () => {
  const light = token(":root", "--sea-cover");
  const dark = token(":root.dark", "--sea-cover");
  expect(light).toBeTruthy();
  expect(dark).toBeTruthy();
  expect(dark).not.toBe(light);
  expect(css).toMatch(/\[data-preview-cover\] \{\s*background: var\(--sea-cover\);/);
});
