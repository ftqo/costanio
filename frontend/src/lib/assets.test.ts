import { test, expect } from "vitest";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SLOTS, ART_SLOT_IDS, slotDef, assetExt, assetURL, type SlotId } from "./assets";
import { cardArtSlot, goodIconSlot } from "./resourceArt";
import { items } from "./resourceArt.json";

const PUBLIC = join(__dirname, "..", "..", "public");

test("each illustrated good has one source variant and both display sizes", () => {
  for (const [id, variant] of Object.entries(items)) {
    if (variant === "shipped") continue;
    expect(variant, id).toMatch(/^\d+$/);
    const icon = goodIconSlot(id);
    expect(icon).toBe(`icon_${id}`);
    expect(cardArtSlot(icon!)).toBe(`card_${id}`);
  }
});

test("registry has the expected core slots", () => {
  const ids = new Set(SLOTS.map((s) => s.id));
  for (const id of ["icon_wood", "devcard_knight", "sound_dice-0"] as SlotId[]) {
    expect(ids.has(id)).toBe(true);
  }
});

test("the pack carries no board art", () => {
  // The board is drawn from models. A `hex_*`, `piece_*` or robber slot here
  // is flat board art, which the pack must not carry.
  for (const s of SLOTS) {
    expect(s.id, `${s.id} is board art`).not.toMatch(/^(hex_|piece_)/);
    expect(["robber", "pirate", "merchant"]).not.toContain(s.id);
  }
});

test("every slot is registered exactly once", () => {
  const ids = SLOTS.map((s) => s.id);
  expect(new Set(ids).size).toBe(ids.length);
});

test("ART_SLOT_IDS is every slot that is not a sound", () => {
  expect(ART_SLOT_IDS).toContain("icon_wood");
  expect(ART_SLOT_IDS).not.toContain("sound_music");
});

test("a slot resolves to its manifest extension", () => {
  expect(assetExt("icon_wood")).toBe("webp");
  expect(assetURL("icon_wood")?.split("?")[0]).toBe("/assets/icon_wood.webp");
});

test("card slots resolve and unknown slots return null", () => {
  // Dev-card faces resolve like any other slot.
  expect(slotDef("devcard_knight")?.kind).toBe("card");
  expect(assetURL("devcard_knight")?.split("?")[0]).toBe("/assets/devcard_knight.webp");
  // An unknown slot resolves to null rather than a guessed URL that would 404.
  expect(assetURL("no_such_slot")).toBeNull();
});

test("the deck back on Play uses a versioned image", () => {
  expect(assetURL("devcard_back")).toMatch(/^\/assets\/devcard_back\.webp\?v=[a-f0-9]{16}$/);
});

test("every resolvable slot points at an existing file", () => {
  for (const s of SLOTS) {
    const url = assetURL(s.id);
    if (!url) continue;
    const { pathname, searchParams } = new URL(url, "https://costan.io");
    const file = join(PUBLIC, pathname);
    expect(existsSync(file), `missing ${url}`).toBe(true);
    if (pathname.endsWith(".webp")) {
      const digest = createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, 16);
      expect(searchParams.get("v"), s.id).toBe(digest);
    }
  }
});
