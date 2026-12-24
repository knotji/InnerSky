// Draws every app icon from assets/icon.svg. Run `npm run icons` after changing it.
import { readFile, writeFile } from "node:fs/promises";
import { createCanvas, GlobalFonts, loadImage } from "@napi-rs/canvas";

const svg = await readFile("assets/icon.svg", "utf8");
const picture = await loadImage(Buffer.from(svg));
// Android may cut a circle out of the middle 80%, so the art is smaller in those files.
const inCircle = await loadImage(Buffer.from(svg.replace('id="art"', 'id="art" transform="translate(256 256) scale(.8) translate(-256 -256)"')));

// Phones cut their own shape out of the full-bleed files. The rounded ones are shown as they are.
for (const [file, size, rounded] of [
  ["public/icons/icon-192.png", 192, true],
  ["public/icons/icon-512.png", 512, true],
  ["public/icons/maskable-192.png", 192, false],
  ["public/icons/maskable-512.png", 512, false],
  ["app/icon.png", 96, true],
  ["app/apple-icon.png", 180, false]
]) {
  const art = file.includes("maskable") ? inCircle : picture;
  art.width = art.height = size;
  const canvas = createCanvas(size, size);
  const context = canvas.getContext("2d");
  if (rounded) {
    context.roundRect(0, 0, size, size, size * 0.225);
    context.clip();
  }
  context.drawImage(art, 0, 0, size, size);
  await writeFile(file, canvas.toBuffer("image/png"));
}

// The picture chats show when someone sends the link.
for (const [subset, family] of [["thai", "Thai"], ["latin", "Latin"]])
  for (const weight of [400, 500])
    GlobalFonts.registerFromPath(`node_modules/@fontsource/mali/files/mali-${subset}-${weight}-normal.woff2`, family);
const sky = await loadImage(await readFile("public/skies/dusk.jpg"));
const preview = createCanvas(1200, 630);
const layer = createCanvas(1200, 630);
const [x, y] = [preview.getContext("2d"), layer.getContext("2d")];
x.fillStyle = "#f7d9c1";
x.fillRect(0, 0, 1200, 630);
y.drawImage(sky, 0, 380, 720, 660, 0, 0, 688, 630);
y.globalCompositeOperation = "destination-out";
const fade = y.createLinearGradient(420, 0, 688, 0);
fade.addColorStop(0, "rgba(0,0,0,0)");
fade.addColorStop(1, "#000");
y.fillStyle = fade;
y.fillRect(420, 0, 780, 630);
x.drawImage(layer, 0, 0);
x.fillStyle = "#2f2440";
x.font = "500 66px Thai, Latin";
x.fillText("วันนี้ฟ้า", 690, 236);
x.fillText("เป็นยังไงบ้าง", 690, 328);
x.font = "400 30px Thai, Latin";
x.fillText("โยนรูปฟ้าของคุณมา", 692, 400);
x.fillText("เดี๋ยวเล่าให้ฟัง", 692, 446);
await writeFile("public/preview.jpg", preview.toBuffer("image/jpeg", 90));
