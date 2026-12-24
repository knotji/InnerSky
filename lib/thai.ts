/** Keeps ๆ between the word it repeats and the word it leads to, and stops browsers from splitting พรุ่งนี้, ตัวเอง and ข้างใน in two. */
export const th = (text: string) => text.replace(/ ๆ( ?)/g, (_, after) => "\u00a0ๆ" + (after && "\u00a0")).replace(/พรุ่งนี้/g, "พรุ่ง\u2060นี้").replace(/(ตัว)(เอง)|(ข้าง)(ใน)/g, (word) => word.replace(/(เอง|ใน)$/, "\u2060$1"));

// Made when first needed, and only where the browser has it: a browser without it must still open the page.
// The spare way keeps each word with the spaces after it. No look-behind: iPhones before iOS 16.4 refuse a whole
// file over one, even on a line they never run.
let words: Intl.Segmenter | undefined;
const pieces = (text: string) =>
  typeof Intl.Segmenter === "function"
    ? Array.from((words ??= new Intl.Segmenter("th", { granularity: "word" })).segment(text), (piece) => piece.segment)
    : (text.match(/[^ ]+ *| +/g) ?? []);

/** Wraps on Thai word boundaries, so a vowel or tone mark never lands alone on the next line. */
export function wrapThai(text: string, fits: (line: string) => boolean): string[] {
  const chunks: string[] = [];
  for (const segment of pieces(th(text))) {
    if (chunks.length && /^[\u00a0\u2060ๆ”)?!.,]/.test(segment)) chunks[chunks.length - 1] += segment;
    else if (chunks.length && /[\u00a0\u2060“(]$/.test(chunks[chunks.length - 1])) chunks[chunks.length - 1] += segment;
    else chunks.push(segment);
  }
  const lines: string[] = [];
  let line = "";
  for (const chunk of chunks) {
    if (line.trim() && !fits((line + chunk).trimEnd())) {
      // Thai spaces separate phrases, so break there when it leaves a line that is not too short.
      const pause = line.trimEnd().lastIndexOf(" ");
      const at = pause > line.length * 0.5 ? pause : line.length;
      lines.push(line.slice(0, at).trim());
      line = line.slice(at).trimStart() + chunk;
    } else line += chunk;
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}
