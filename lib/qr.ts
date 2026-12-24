import qrcode from "qrcode-generator";

/** The squares of a QR code for `text`: true is dark. Level M survives a creased screen or a compressed picture. */
export function squares(text: string): boolean[][] {
  const code = qrcode(0, "M");
  code.addData(text);
  code.make();
  const count = code.getModuleCount();
  return Array.from({ length: count }, (_, row) => Array.from({ length: count }, (_, column) => code.isDark(row, column)));
}

type Pen = { fillStyle: unknown; fillRect(x: number, y: number, width: number, height: number): void; beginPath(): void; roundRect(x: number, y: number, width: number, height: number, radius: number): void; fill(): void };

/**
 * Draws a QR code on a light plate, `size` wide including the quiet edge scanners need. Squares land on whole pixels,
 * because a blurred edge is what makes a phone camera give up. Works on a browser canvas and on the server's.
 */
export function drawQr(pen: Pen, text: string, left: number, top: number, size: number, dark = "#16181d", plate = "#ffffff") {
  const grid = squares(text);
  // Three squares of clear edge: the plate is all the margin there is when the ground around it is dark.
  const QUIET = 3;
  const cell = Math.floor(size / (grid.length + QUIET * 2));
  const inner = cell * grid.length;
  const edge = Math.round((size - inner) / 2);
  pen.fillStyle = plate;
  // iPhones on iOS 15 have no roundRect. A square plate scans just as well, and the picture still gets made.
  if (typeof pen.roundRect === "function") {
    pen.beginPath();
    pen.roundRect(left, top, size, size, Math.round(size * 0.09));
    pen.fill();
  } else pen.fillRect(left, top, size, size);
  pen.fillStyle = dark;
  grid.forEach((row, y) => row.forEach((on, x) => on && pen.fillRect(left + edge + x * cell, top + edge + y * cell, cell, cell)));
  return { cell, count: grid.length };
}
