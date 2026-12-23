type Rgb = number[];
export type SkyKind = "warm" | "blue" | "grey" | "night" | "pale";
export type Tint = { kind: SkyKind; page: string; ink: string };

export const COLS = 24;
export const ROWS = 48;

const mix = (a: Rgb, b: Rgb, t: number): Rgb => a.map((v, i) => v + (b[i] - v) * t);
const mean = (list: Rgb[]) => list.reduce((sum, p) => sum.map((v, i) => v + p[i] / list.length), [0, 0, 0]);
const hex = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
export const luminance = (c: Rgb) => {
  const [r, g, b] = c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: Rgb, b: Rgb) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

/** Takes the page colours from the photo itself, always with enough contrast to read. Pixels are COLS x ROWS, top row first. */
export function tintFrom(pixels: Rgb[]): Tint {
  const rows = (from: number, to: number) => pixels.slice(Math.floor(ROWS * from) * COLS, Math.floor(ROWS * to) * COLS);
  const sky = rows(0, 0.72);
  const average = mean(sky);
  const light = (average[0] + average[1] + average[2]) / 3;
  const spread = Math.max(...average) - Math.min(...average);
  const warm = sky.filter((p) => p[0] > p[2] + 18 && p[0] > 110).length / sky.length;
  const kind: SkyKind = light < 75 ? "night" : warm > 0.22 ? "warm" : spread < 26 ? "grey" : light > 205 ? "pale" : "blue";

  let page = mean(rows(0.46, 0.7));
  let ink = mean(rows(0, 0.35));
  if (light < 85) {
    while (luminance(page) > 0.035) page = mix(page, [0, 0, 0], 0.06);
    ink = mix(ink, [255, 250, 238], 0.93);
  } else {
    page = mix(page, [255, 255, 255], 0.22);
    while (luminance(page) < 0.6) page = mix(page, [255, 255, 255], 0.06);
    ink = mix(ink, [0, 0, 0], 0.45);
    while (contrast(page, ink) < 8.5) ink = mix(ink, [0, 0, 0], 0.08);
  }
  return { kind, page: hex(page), ink: hex(ink) };
}
