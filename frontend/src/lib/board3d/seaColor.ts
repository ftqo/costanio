// The page behind the board, and the colour conversion the board's tints use.
//
// The page is per look and lives in `boardTheme.ts` (`pageHex`): it shows behind
// the transparent canvas and is what the fog fades to, one value or the sea
// grows a rim (see oceanRadius). This file keeps the day value other code names.
//
// The sea's own colours are not here: see `SEA_TONES` in `seaSheet.ts`.
export const PAGE_BLUE_HEX = "#1159c1";

/** Linear-light RGB, which is the space palette.json and vertex colours are in. */
export type RGB = [number, number, number];

/**
 * sRGB hex to linear RGB, using the full piecewise transfer function. A 2.2
 * power is off by nearly a third in the dark end, where this blue's red channel
 * (0.067 sRGB) sits.
 */
export function hexToLinear(hex: string): RGB {
  const n = parseInt(hex.replace("#", ""), 16);
  const to = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return [to((n >> 16) & 255), to((n >> 8) & 255), to(n & 255)];
}
