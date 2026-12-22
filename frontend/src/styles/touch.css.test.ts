import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";

const css = readFileSync(join(__dirname, "../index.css"), "utf8");

// Below 16px iOS Safari zooms the page into a focused field and stays zoomed.
// The rule has to sit outside every @layer to beat the fields' own utilities.
test("fields are 16px on a touch screen, outside the layers", () => {
  const at = css.search(
    /@media \(pointer: coarse\) \{\s*:is\(input, select, textarea\) \{\s*font-size: 16px;/,
  );
  expect(at).toBeGreaterThan(0);
  const before = css.slice(0, at).replace(/\/\*[\s\S]*?\*\//g, "");
  expect(before.split("{").length).toBe(before.split("}").length);
});
