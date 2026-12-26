import { afterEach, expect, it, vi } from "vitest";
import { spare } from "@/lib/spare";
import { wrapThai } from "@/lib/thai";

afterEach(() => vi.unstubAllGlobals());

it.each([true, false])("fits every spare line with Intl.Segmenter = %s", (enabled) => {
  if (!enabled) vi.stubGlobal("Intl", { Segmenter: undefined });
  const samples = Object.values(spare).flat().flatMap((row) => Object.values(row));
  samples.push("แสงแรกของเช้าวันนี้ค่อย ๆ เปลี่ยนสีไปเรื่อย ๆ".repeat(3));
  const compact = (line: string) => line.replace(/[\s\u2060]/g, "");
  for (const text of samples) {
    for (const width of [12, 18, 25]) {
      const fits = (line: string) => line.length <= width;
      const lines = wrapThai(text, fits);
      expect(compact(lines.join(""))).toBe(compact(text));
      for (const line of lines) {
        expect(fits(line), line).toBe(true);
        expect(line).not.toMatch(/^[\u0e30-\u0e3a\u0e45-\u0e4e]/);
        expect(line).not.toMatch(/[เ-ไ]$/);
      }
    }
  }
});
