import { COLS, ROWS, tintFrom, type Tint } from "@/lib/colour";
import type { Reading } from "@/lib/gemini";
import { drawQr } from "@/lib/qr";
import { siteName, siteUrl } from "@/lib/site";
import { wrapThai } from "@/lib/thai";

export type Photo = { src: string; width: number; height: number; tint: Tint };

export const load = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Cannot open this picture"));
    image.src = src;
  });

function shrink(image: HTMLImageElement, longest: number) {
  const scale = Math.min(1, longest / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Redrawing the picture also drops the place and device details phones hide inside photos. */
export async function open(src: string): Promise<Photo> {
  const image = await load(src);
  const canvas = shrink(image, 1280);
  const tiny = document.createElement("canvas");
  tiny.width = COLS;
  tiny.height = ROWS;
  const context = tiny.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(canvas, 0, 0, COLS, ROWS);
  const { data } = context.getImageData(0, 0, COLS, ROWS);
  const pixels = Array.from({ length: COLS * ROWS }, (_, i) => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]]);
  return { src: canvas.toDataURL("image/jpeg", 0.84), width: canvas.width, height: canvas.height, tint: tintFrom(pixels) };
}

/** A small copy is enough for the AI, and it answers sooner. */
export async function forAi(photo: Photo): Promise<Blob> {
  const canvas = shrink(await load(photo.src), 768);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No picture"))), "image/jpeg", 0.8)
  );
}

/** The picture people keep: the photo melting into its own colour, with the words below it. 1080x1920. */
export async function drawCard(photo: Photo, reading: Reading, date: string): Promise<Blob> {
  await Promise.all(["400 40px Mali", "500 40px Mali"].map((font) => document.fonts.load(font, "ฟ้า a")));
  const image = await load(photo.src);
  const W = 1080;
  const H = 1920;
  const QR = 216;
  const make = () => {
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    return [canvas, canvas.getContext("2d")!] as const;
  };
  const [canvas, x] = make();
  const [layer, y] = make();
  x.fillStyle = photo.tint.page;
  x.fillRect(0, 0, W, H);

  const tall = Math.max(900, Math.min(1080, (W * photo.height) / photo.width));
  const scale = Math.max(W / photo.width, tall / photo.height);
  y.drawImage(image, (W - photo.width * scale) / 2, (tall - photo.height * scale) / 2, photo.width * scale, photo.height * scale);
  y.globalCompositeOperation = "destination-out";
  const fade = y.createLinearGradient(0, tall * 0.68, 0, tall);
  fade.addColorStop(0, "rgba(0,0,0,0)");
  fade.addColorStop(1, "#000");
  y.fillStyle = fade;
  y.fillRect(0, tall * 0.68, W, H);
  x.drawImage(layer, 0, 0);

  x.fillStyle = photo.tint.ink;
  const lines = (text: string, font: string) => {
    x.font = font;
    return wrapThai(text, (line) => x.measureText(line).width <= W - 176);
  };
  // Instagram covers the lowest part of a story, so everything stays above it, and the words stay above the QR code.
  // Leave room for the extra lines when a browser has no Thai word segmentation.
  const smallest = 24;
  for (let size = 84; size >= smallest; size -= 2) {
    const small = Math.round(size * 0.7);
    const look = lines(reading.look, `400 ${small}px Mali`);
    const heal = lines(reading.heal, `500 ${size}px Mali`);
    const name = lines(reading.name, `500 ${small}px Mali`);
    const height = (name.length + look.length) * small * 1.65 + 26 + heal.length * size * 1.55;
    if (tall + height > H - 200 - QR - 40 && size > smallest) continue;
    let at = tall + small;
    for (const line of name) {
      x.fillText(line, 88, at, W - 176);
      at += small * 1.65;
    }
    x.font = `400 ${small}px Mali`;
    for (const line of look) {
      x.fillText(line, 88, at, W - 176);
      at += small * 1.65;
    }
    at += 26 + (size - small);
    x.font = `500 ${size}px Mali`;
    for (const line of heal) {
      x.fillText(line, 88, at, W - 176);
      at += size * 1.55;
    }
    break;
  }
  // The way back to the site is a code to scan, since nobody can tap an address inside a picture.
  drawQr(x, siteUrl, W - 88 - QR, H - 200 - QR + 8, QR);
  x.fillStyle = photo.tint.ink;
  x.font = "400 32px Mali";
  x.fillText(date, 88, H - 200);
  x.textAlign = "right";
  x.fillText(new URL(siteUrl).host, W - 88 - QR - 28, H - 200);
  x.font = "500 38px Mali";
  x.fillText(siteName, W - 88 - QR - 28, H - 252);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("No picture"))), "image/jpeg", 0.92)
  );
}
