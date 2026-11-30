import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { avatarColor } from "./avatarColor";
import { UNSEATED_CHAT_COLOR, chatSenderColor } from "./chatSenderColor";
import { seatColor } from "./hexgeo";

// Ten seats whose user ids are deliberately out of step with seat numbers,
// as they are after the start-of-game seating shuffle.
const seats = Array.from({ length: 10 }, (_, no) => ({ no, user_id: 100 + ((no * 7 + 3) % 10) }));

describe("chatSenderColor", () => {
  it("uses the sender's seat colour, not an account-id hash", () => {
    for (const s of seats) {
      expect(chatSenderColor(s.user_id, seats, seatColor)).toBe(seatColor(s.no));
    }
    // The old source disagreed with the board for at least one seat; if this
    // ever stops holding, the case above no longer proves anything.
    expect(seats.some((s) => avatarColor(s.user_id) !== seatColor(s.no))).toBe(true);
  });

  it("follows whatever colorOf says (chosen colour, colourblind palette)", () => {
    const chosen = (no: number) => (no === 4 ? "#123456" : seatColor(no));
    const s4 = seats.find((s) => s.no === 4)!;
    expect(chatSenderColor(s4.user_id, seats, chosen)).toBe("#123456");
  });

  it("draws spectators and an unloaded roster in the neutral colour", () => {
    expect(chatSenderColor(999, seats, seatColor)).toBe(UNSEATED_CHAT_COLOR);
    expect(chatSenderColor(seats[0].user_id, undefined, seatColor)).toBe(UNSEATED_CHAT_COLOR);
  });
});

// Both chat surfaces (the lobby's and the in-game feed) must colour senders
// through chatSenderColor. They used to call avatarColor(c.user_id) directly.
describe("chat surfaces", () => {
  for (const route of ["Game.tsx", "Lobby.tsx"]) {
    it(`${route} colours chat senders by seat`, () => {
      const src = readFileSync(join(__dirname, "..", "routes", route), "utf8");
      expect(src).not.toMatch(/avatarColor\(c\.user_id\)/);
      expect(src).toMatch(/chatSenderColor\(\s*c\.user_id/);
    });
  }
});
