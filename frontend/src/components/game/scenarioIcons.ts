import { drawIcon } from "@/lib/drawIcon";
import { Cube, Fish, Flag, User } from "@/lib/icons";
export const scenarioIcons = {
  rider: drawIcon("M3 21l2-9 6-6 2-4 3 4 6 5-3 4-5-2-1 3 3 5Z", "M4 8l4-4m7 5h.1"),
  wagon: drawIcon(
    "M2 5h15v10H4ZM6 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0m9 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
    "M17 9l5-2M8 9v2m4-2v2",
  ),
  cship: drawIcon("M2 14h20l-4 6H6ZM4 14V5h7v9m0-6h8v6", "M7 9h1"),
  crew: drawIcon(
    "M3 8a4 4 0 1 0 8 0 4 4 0 1 0-8 0M2 20q1-6 5-6t6 6ZM15 5a3.5 3.5 0 1 1 0 7m1 3q5 0 6 5h-5",
  ),
  person: User,
  hset: drawIcon("M3 10 12 2l9 8h-3v5H6v-5Z", "M2 20q2-2 5 0t5 0 5 0 5 0"),
  flag: Flag,
  raider: drawIcon("M3 13V9L1 4l6 3q5-4 10 0l6-3-2 5v4l-3 7-6-4-6 4Z", "M7 12h10m-5-5v9"),
  fish: Fish,
  spice: drawIcon("M2 20Q12 17 12 8q2-5 8-1 1 13-18 13Z", "M17 6q0-3 4-4m-9 8 7 2"),
  castle: drawIcon("M3 21l1-9-2-3V4h5v4h3V4h4v4h3V4h5v5l-2 3 1 9Z", "M10 21v-5h4v5"),
  delivery: Cube,
};
