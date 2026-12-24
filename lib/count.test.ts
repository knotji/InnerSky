import { describe, expect, it } from "vitest";
import { count, countFrom, counts, dayOf } from "@/lib/count";

describe("the numbers of each day", () => {
  it("uses the date in Thailand", () => {
    expect(dayOf(Date.UTC(2031, 0, 5, 16, 59))).toBe("2031-01-05");
    expect(dayOf(Date.UTC(2031, 0, 5, 17, 0))).toBe("2031-01-06");
  });

  it("adds up by day, and keeps thirty days", () => {
    const first = Date.UTC(2032, 0, 1, 3);
    count("open", first);
    count("open", first);
    count("cards", first);
    expect(counts()["2032-01-01"]).toEqual({ open: 2, cards: 1 });
    for (let day = 1; day <= 30; day++) count("open", first + day * 86_400_000);
    expect(counts()["2032-01-01"]).toBeUndefined();
    expect(Object.keys(counts()).length).toBe(30);
  });

  it("takes ten a day from one address, and starts again the next day", () => {
    const noon = Date.UTC(2033, 0, 1, 5);
    const taken = Array.from({ length: 12 }, () => countFrom("1.2.3.4", "open", noon));
    expect(taken.filter(Boolean).length).toBe(10);
    expect(countFrom("5.6.7.8", "open", noon)).toBe(true);
    expect(counts()["2033-01-01"].open).toBe(11);
    expect(countFrom("1.2.3.4", "open", noon + 86_400_000)).toBe(true);
  });
});

describe("the old address on Vercel", () => {
  it("sends every path to the new address, and leaves the new address alone", async () => {
    const file = "../next.config.mjs";
    const [rule] = await (await import(/* @vite-ignore */ file)).default.redirects();
    const host = new RegExp(`^(?:${rule.has[0].value})$`);
    expect(host.test("innersky.vercel.app")).toBe(true);
    expect(host.test("innersky.knotji.dev")).toBe(false);
    expect(host.test("healthcheck.railway.app")).toBe(false);
    expect(rule).toMatchObject({ source: "/:path*", destination: "https://innersky.knotji.dev/:path*", permanent: true });
  });
});
