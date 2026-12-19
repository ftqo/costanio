// Shared SVG drawings. Rounded joins and open counters keep the smaller HUD sizes legible.
import { drawIcon as icon } from "./drawIcon";

export const ArrowCounterClockwise = icon("", "M3 4v6h6M3 10a9 9 0 1 1 2 8");
export const ArrowFatUp = icon("M3 12 12 2l9 10h-5v9H8v-9Z");
export const ArrowLeft = icon("", "M20 12H4m7-7-7 7 7 7");
export const ArrowRight = icon("", "M4 12h16m-7-7 7 7-7 7");
export const ArrowsLeftRight = icon("", "M3 8h18l-5-5M21 16H3l5 5");
export const Bank = icon("M2 9 12 3l10 6Z", "M5 12v5m5-5v5m4-5v5m5-5v5M3 21h18");
export const Boat = icon("M2 15h20l-4 6H6ZM10 3 3 12h7ZM14 4v8h7Q19 7 14 4Z");
export const Boot = icon("M4 3h10l-1 9 7 3q2 1 1 6H10l-1-2-1 2H3L4 12Z", "M4 7h9M10 12l3 1");
export const Bridge = icon("M2 18v-8q10-7 20 0v8h-4a6 6 0 0 0-12 0Z", "M2 6V3m20 3V3");
export const Buildings = icon("M3 21V6L13 3v18ZM13 9h7v12h-7Z", "M7 9h1m-1 4h1m-1 4h1m9-4v3");
export const CaretDown = icon("", "M5 9l7 7 7-7");
export const CaretLeft = icon("", "M15 5l-7 7 7 7");
export const CaretRight = icon("", "M9 5l7 7-7 7");
export const Certificate = icon(
  "M9 18H3V4h18v7M12 15a4 4 0 1 0 8 0 4 4 0 1 0-8 0",
  "M7 9h7M7 13h1m5 5v4l3-2 3 2v-4",
);
export const ChatCircle = icon("M4 17C-3 0 21-3 22 11q0 11-13 9l-6 2Z");
export const ChatText = icon(
  "M5 4h14q3 0 3 3v8q0 3-3 3h-8l-6 4v-4q-3 0-3-3V7q0-3 3-3Z",
  "M7 9h10M7 13h6",
);
export const Check = icon("", "M4 12l5 5L20 6");
export const CircleNotch = icon("", "M18 5a9 9 0 1 1-8-2");
export const Coins = icon(
  "M2 7a6 3 0 1 0 12 0 6 3 0 1 0-12 0M2 7v9q0 4 7 4M11 16a5.5 5.5 0 1 0 11 0 5.5 5.5 0 1 0-11 0",
  "M2 12q1 2 5 2m7-7v2m3 6v2",
);
export const Compass = icon(
  "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0",
  "",
  "M17.5 6.5 14 14 6.5 17.5 10 10Z",
);
export const Cube = icon("M12 2 21 7v10l-9 5-9-5V7Z", "M3 7l9 5 9-5m-9 5v10");
const crown = "M2 6l6 5 4-8 4 8 6-5-3 14H5Z";
export const CrownSimple = icon(crown, "M6 16h12", "", crown);
const pip = (x: number, y: number, r = 1.6) =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`;
export const DiceFive = icon(
  "M7 3h10q4 0 4 4v10q0 4-4 4H7q-4 0-4-4V7q0-4 4-4Z",
  "",
  pip(8, 8) + pip(16, 8) + pip(12, 12) + pip(8, 16) + pip(16, 16),
);
export const DotsThreeVertical = icon("", "", pip(12, 5, 2) + pip(12, 12, 2) + pip(12, 19, 2));
export const DownloadSimple = icon("", "M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4");
export const Eye = icon("M2 12Q12-4 22 12 12 28 2 12Z", "", pip(12, 12, 3.6));
export const FilmStrip = icon("M3 4h18v16H3Z", "M3 9h18M3 15h18M9 4v5m6-5v5M9 15v5m6-5v5");
export const Fish = icon("M2 12Q9 2 16 9l6-4v14l-6-4Q9 22 2 12Z", "", pip(8, 11, 1.4));
export const Flag = icon("M5 4q4-3 9 0t7 0v10q-4 2-8 0t-8 0Z", "M5 14v8");
export const Funnel = icon("M2 4h20l-8 9v6l-4 2v-8Z");
export const GearSix = icon(
  "M9 5l1-3h4l1 3 3 1 2-.2 2 4-2 2v1l2 2-2 4-3-.7-2 1-1 3h-4l-1-3-2-1-3 .7-2-4 2-2v-1l-2-2 2-4L6 6Z",
  "M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
);
export const Globe = icon(
  "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0",
  "M2 12h20M12 2C6 7 6 17 12 22 18 17 18 7 12 2Z",
);
export const HandDeposit = icon(
  "M2 16h6l6 1q2 0 1-3l-5-2M15 17l6-4q3 2-2 5l-6 4-11-2Z",
  "M12 2v7L8 5m4 4 4-4",
);
export const Handshake = icon(
  "M2 11l4-6 5 1 4-1 7 6-3 5-7 5-8-6Z",
  "M11 6l-3 5q1 3 5-1l6 6M12 15l3 3",
);
const heart = "M12 21C8 18 2 14 2 8 2 2 9 1 12 6 15 1 22 2 22 8 22 14 16 18 12 21Z";
export const Heart = icon(heart, "", "", heart);
export const House = icon("M2 11 12 2l10 9h-3v10h-5v-7h-4v7H5V11Z");
export const Info = icon("M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0", "M11 11h1v6h2", pip(12, 7));
const bolt = "M14 1 4 14h6l-1 9L21 9h-8Z";
export const Lightning = icon(bolt, "", "", bolt);
export const List = icon("", "M3 6h18M3 12h18M3 18h18");
export const LockSimple = icon("M4 10h16v11H4Z", "M7 10V7a5 5 0 0 1 10 0v3m-5 5v2");
export const Minus = icon("", "M5 12h14");
export const Moon = icon("M20 16A10 10 0 0 1 8 3a9.5 9.5 0 1 0 12 13Z");
export const Path = icon(
  "M3 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0M15 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
  "M9 6h8q6 0 3 5L5 14q-4 4 2 4h8",
);
export const PencilSimple = icon("M3 21l2-7L17 2l5 5L10 19Z", "M14 5l5 5");
const pause = "M5 4h5v16H5ZM14 4h5v16h-5Z";
export const Pause = icon(pause, "", "", pause);
const play = "M5 3 21 12 5 21Z";
export const Play = icon(play, "", "", play);
export const Plus = icon("", "M4 12h16M12 4v16");
export const Question = icon(
  "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0",
  "M9 9a3 3 0 1 1 4 3q-1 .5-1 1.5",
  pip(12, 17),
);
export const Robot = icon(
  "M6 7h12q3 0 3 3v7q0 3-3 3H6q-3 0-3-3v-7q0-3 3-3Z",
  "M12 7V3M8 13v1m8-1v1",
  pip(12, 3, 2),
);
export const Scroll = icon(
  "M5 7Q2 7 3 3h14q3 0 3 3v11M6 4v14q0 3 3 3h10q3 0 3-4H10",
  "M10 8h6m-6 4h4",
);
const shield = "M12 2 21 5v6q0 7-9 11-9-4-9-11V5Z";
export const ShieldCheck = icon(shield, "M8 12l3 3 5-6");
export const ShieldWarning = icon(shield, "M12 7v5", pip(12, 16));
export const SignOut = icon("", "M10 3H4v18h6m-1-9h13l-5-5m5 5-5 5");
export const Skull = icon(
  "M6 21v-4C-2 14 1 3 12 3s14 11 6 14v4Z",
  "M10 21v-3m4 3v-3",
  pip(8, 11, 2.2) + pip(16, 11, 2.2),
);
export const Sparkle = icon("M12 2Q13 11 22 12 13 13 12 22 11 13 2 12 11 11 12 2Z");
const speaker = "M3 8h4l6-5v18l-6-5H3Z";
export const SpeakerHigh = icon(speaker, "M17 9q2 3 0 6m3-9q4 6 0 12");
export const SpeakerSlash = icon("M3 8h4l6-5v7m0 7v4l-6-5H3V8", "M3 3l18 18m-4-13q2 3 1 5");
export const Stack = icon("M2 8 12 3l10 5-10 5Z", "M2 12l10 5 10-5M2 16l10 5 10-5");
export const Storefront = icon(
  "M5 3h14l3 7q-2 5-7 1-3 4-6 0-5 4-7-1ZM4 13v8h16v-8",
  "M10 21v-5h4v5M10 4 9 10m5-6 1 6",
);
export const Sun = icon(
  "M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0",
  "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
);
export const Sword = icon("M7 14 17 3l5-1-1 5-11 10Z", "M5 12l7 7M3 21l5-5");
export const Translate = icon(
  "",
  "M3 6h12M9 3v3m4 0Q11 15 3 18m2-9q2 4 6 6M13 21l4.5-11L22 21m-7-4h5",
);
export const UploadSimple = icon("", "M12 15V3L7 8m5-5 5 5M4 17v4h16v-4");
export const Trophy = icon(
  "M6 3h12v5q0 7-6 8-6-1-6-8Z",
  "M6 6H2q0 6 5 6m11-6h4q0 6-5 6m-5 4v5m-5 0h10",
);
export const User = icon("M7 7a5 5 0 1 0 10 0A5 5 0 1 0 7 7M3 21Q4 14 12 14T21 21Z");
export const UsersThree = icon(
  "M8 9a4 4 0 1 0 8 0 4 4 0 1 0-8 0M5 21q1-6 7-6t7 6",
  "M4 6Q0 9 4 12m16-6q4 3 0 6M2 17l2-2m18 2-2-2",
);
export const Wall = icon("M2 5h20v14H2Z", "M2 12h20M8 5v7m8-7v7m-4 0v7");
export const Warning = icon("M12 2 22 21H2Z", "M12 9v4", pip(12, 17));
export const X = icon("", "M5 5l14 14M19 5 5 19");
