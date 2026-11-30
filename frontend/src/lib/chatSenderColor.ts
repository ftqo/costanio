import type { Seat } from "./types";

/**
 * The dot colour for a chat sender who holds no seat (a spectator, or a
 * seat-holder whose roster has not loaded yet). Neutral on purpose: any hue
 * here would read as "that player", which is the confusion this exists to
 * prevent.
 */
export const UNSEATED_CHAT_COLOR = "var(--muted-foreground)";

/**
 * The colour a chat line draws its sender in: the colour of the seat that
 * user holds, through the same `colorOf` the board, seat rail and panels use,
 * so a player's name in chat matches their pieces (chosen colour, seat-order
 * default and colourblind palette alike, for every seat count).
 *
 * It used to be `avatarColor(user_id)`, a six-colour hash of the account id
 * that has nothing to do with the seat, so a red player could chat in blue.
 */
export function chatSenderColor(
  userId: number,
  seats: readonly Pick<Seat, "no" | "user_id">[] | undefined,
  colorOf: (seat: number) => string,
): string {
  const seat = seats?.find((s) => s.user_id === userId);
  return seat ? colorOf(seat.no) : UNSEATED_CHAT_COLOR;
}
