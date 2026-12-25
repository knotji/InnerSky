import { readFileSync } from "node:fs";
import { loadImage, createCanvas } from "@napi-rs/canvas";
import { afterEach, describe, expect, it, vi } from "vitest";
import manifest from "@/app/manifest";
import { POST } from "@/app/api/read/route";
import { COLS, ROWS, contrast, tintFrom } from "@/lib/colour";
import { Busy, parseAnswer, readSky } from "@/lib/gemini";
import { stale } from "@/lib/last";
import { allowed, visitor, visitors } from "@/lib/limit";
import { landing, placeOf } from "@/lib/place";
import { spare } from "@/lib/spare";

const photo = readFileSync("public/skies/dusk.jpg");
const good = { isSky: true, name: "ฟ้าที่ยังไม่รีบสว่าง", step: "ยืนตรงที่มีแดดสักหนึ่งนาที", look: "เมฆบังแดดไว้ตั้งครึ่ง แต่แสงก็ยังออกมาได้", heal: "วันนี้คุณยังไม่สว่างเต็มที่ก็ไม่เป็นไร" };
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(status === 200 ? { steps: [{ type: "thought" }, { type: "model_output", content: [{ type: "text", text: JSON.stringify(body) }] }] } : body), { status });
let guest = 0;
const send = (body: BodyInit = new Uint8Array(photo), query = "", headers: Record<string, string> = {}) =>
  POST(
    new Request(`http://localhost/api/read${query}`, {
      method: "POST",
      body,
      headers: { "content-type": "image/jpeg", "x-real-ip": `10.0.0.${++guest}`, ...headers },
      duplex: "half"
    } as RequestInit)
  );
/** Gemini never answers: the call ends only when it is told to stop. */
const hang = (...[, init]: Parameters<typeof fetch>) =>
  new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(new DOMException("stopped", "AbortError"))));

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("reading a sky", () => {
  it("sends the photo, the voice and no storage, and returns every part of the reading", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test");
    const ask = vi.fn(async (..._: Parameters<typeof fetch>) => reply(good));
    vi.stubGlobal("fetch", ask);
    const response = await send(undefined, "?voice=5");
    expect(await response.json()).toEqual({ name: good.name, look: good.look, heal: good.heal, step: good.step });
    const body = JSON.parse(String(ask.mock.calls[0][1]?.body));
    expect(body).toMatchObject({ model: "gemini-3.1-flash-lite", store: false });
    expect(body.input[0].text).toContain("กวน");
    expect(body.input[1].data).toBe(photo.toString("base64"));
  });

  it("tries the next model when the first is out of quota, and says so when all are", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const ask = vi.fn().mockResolvedValueOnce(reply({}, 429)).mockResolvedValueOnce(reply(good));
    vi.stubGlobal("fetch", ask);
    expect((await send()).status).toBe(200);
    vi.stubGlobal("fetch", vi.fn(async () => reply({}, 429)));
    expect((await send()).status).toBe(503);
    vi.stubEnv("GEMINI_API_KEY", "");
    expect((await send()).status).toBe(503);
  });

  it("tells a picture without sky apart", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test");
    vi.stubGlobal("fetch", vi.fn(async () => reply({ isSky: false, look: "", heal: "" })));
    expect(await (await send()).json()).toEqual({ isSky: false });
  });

  it("refuses other files, unknown voices, big uploads and too many tries", async () => {
    expect((await send("not a photo ".repeat(20))).status).toBe(400);
    expect((await send(undefined, "?voice=9")).status).toBe(400);
    expect((await send(new Uint8Array(1_500_001))).status).toBe(413);
    expect((await send(new Uint8Array(1_500_001), "", { "content-length": "" })).status).toBe(413);
    for (let i = 0; i < 8; i++) expect(allowed("same", 8, 1000)).toBe(true);
    expect(allowed("same", 8, 1000)).toBe(false);
    expect(allowed("same", 8, 1000 + 11 * 60_000)).toBe(true);
  });

  it("rejects sentences that are not clean short Thai", () => {
    for (const look of ["", "Beautiful sky today", "เมฆตั้งใจว่าyมาให้คุณมอง", "ไม่ต้องคว้าไว้ทุกอย่างห\u0631อก", "<b>ฟ้าสวยมากเลยวันนี้</b>", "ฟ้า".repeat(80)])
      expect(() => parseAnswer(JSON.stringify({ ...good, look }))).toThrow();
    for (const name of ["ฟ้า", "ฟ้าที่".repeat(9)]) expect(() => parseAnswer(JSON.stringify({ ...good, name }))).toThrow();
    expect(() => parseAnswer(JSON.stringify({ ...good, step: undefined }))).toThrow();
  });
});

it("catches garbled Thai and asks the same model again", async () => {
  vi.stubEnv("GEMINI_API_KEY", "test");
  const ask = vi.fn().mockResolvedValueOnce(reply({ ...good, step: "แล้วปล่อยให้ืกอย่างนิ่งอยู่ตรงนั้น" })).mockResolvedValueOnce(reply(good));
  vi.stubGlobal("fetch", ask);
  expect((await send()).status).toBe(200);
  expect(ask.mock.calls.map(([, init]) => JSON.parse(init.body).model)).toEqual(Array(2).fill("gemini-3.1-flash-lite"));
  const fine = "น้ำค้างเกาะก็ได้ เสื้อผ้าชิ้นนี้ ปีนี้สิ่งที่สำคัญคือจังหวะ เล่นเปียโนอยู่ใกล้ ๆ";
  expect(parseAnswer(JSON.stringify({ ...good, look: fine }))?.look).toBe(fine);
});

it("keeps funerals and ghosts out of the sky, but not butterflies or meteors", () => {
  const named = (name: string) => () => parseAnswer(JSON.stringify({ ...good, name }));
  for (const name of ["ฟ้าที่กำลังจุดธูปใจ", "ฟ้าของดวงวิญญาณ", "ฟ้าที่มีผีลอยมา", "ฟ้าที่ยกมือไหว้"]) expect(named(name), name).toThrow();
  for (const name of ["ฟ้าที่มีผีเสื้อบิน", "ฟ้าที่รอผีพุ่งไต้", "ฟ้าที่โล่งใจ", "ฟ้าที่ยังไหวอยู่"]) expect(named(name), name).not.toThrow();
});

it("never tells a tired reader to let everything go, give up or disappear", () => {
  const said = (heal: string) => () => parseAnswer(JSON.stringify({ ...good, heal }));
  for (const line of ["ถ้าคุณเหนื่อยจนอยากปล่อยทุกอย่าง ก็ลองปล่อยดู", "วันนี้ทิ้งทุกเรื่อง ไว้ก็ได้", "ถ้าไม่ไหว ยอมแพ้ก็ได้นะ", "คืนนี้ลองหายไปสักพัก", "อยากปล่อยก็ปล่อยเลยนะ", "พักมือจากทุกเรื่องก่อนนะ", "อยู่ตรงนี้ต่อไม่ไหวเป็นเรื่องปกติ", "ปล่อยผ่านไป ไม่ต้องสนใจอะไรอีก", "หลับไปตลอดคืน ไม่ต้องตื่นมาคิด"]) expect(said(line), line).toThrow();
  for (const line of ["วางเรื่องที่หนักไว้ตรงนี้ก่อน พรุ่งนี้ค่อยหยิบต่อ", "ปล่อยไม่หมดก็ไม่เป็นไร ถือให้เบาลงนิดเดียวก็พอ", "ฟ้าก็ยังไม่ได้หายไปไหน", "ปล่อยไหล่ลงช้า ๆ สักครู่"]) expect(said(line), line).not.toThrow();
});

it("spaces ๆ the Thai way", () => {
  expect(parseAnswer(JSON.stringify({ ...good, step: "มองไปรอบๆ ห้องช้าๆ" }))?.step).toBe("มองไปรอบ ๆ ห้องช้า ๆ");
});

describe("colours", () => {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  it("always gives readable words, from black to white and every hue", () => {
    for (let r = 0; r <= 255; r += 51)
      for (let g = 0; g <= 255; g += 51)
        for (let b = 0; b <= 255; b += 51) {
          const { page, ink } = tintFrom(Array.from({ length: COLS * ROWS }, () => [r, g, b]));
          expect(contrast(rgb(page), rgb(ink)), `${r},${g},${b}`).toBeGreaterThanOrEqual(7);
        }
  });
  it.each([["dusk", "warm"], ["noon", "blue"], ["night", "night"]])("knows %s", async (name, kind) => {
    const context = createCanvas(COLS, ROWS).getContext("2d");
    context.drawImage(await loadImage(`public/skies/${name}.jpg`), 0, 0, COLS, ROWS);
    const { data } = context.getImageData(0, 0, COLS, ROWS);
    const tint = tintFrom(Array.from({ length: COLS * ROWS }, (_, i) => [...data.slice(i * 4, i * 4 + 3)]));
    console.log(name, tint);
    expect(tint.kind).toBe(kind);
  });
});

it("holds spare sentences to the same rules as the AI", () => {
  for (const line of Object.values(spare).flat()) expect(parseAnswer(JSON.stringify({ isSky: true, ...line }))).toEqual(line);
});

it("lists only icons that exist at the size it claims", async () => {
  for (const { src, sizes } of manifest().icons ?? []) {
    const image = await loadImage(`public${src}`);
    expect(`${image.width}x${image.height}`).toBe(sizes);
  }
});

it("keeps numbers, links and tags that a photo may have planted out of the sentence", () => {
  const said = (heal: string) => () => parseAnswer(JSON.stringify({ ...good, heal }));
  for (const line of ["เหนื่อยเมื่อไหร่ โทร 0812345678 ได้เลย", "คืนนี้ลองนับ ๑๒๓ ไปด้วยกัน", "ทักมาที่ @ฟ้าใส ได้เสมอ", "ติดแท็ก #ฟ้าวันนี้ ไว้นะ", "แวะไปที่ ฟ้า.ไทย ก่อนนอน", "ฟ้าผืนนี้รออยู่ที่ ://ฟ้า นะ"]) expect(said(line), line).toThrow();
  for (const line of ["ยืนตรงที่มีแดดสักห้านาที แล้วค่อยไปต่อ", "วันนี้พอแค่นี้ก่อนก็ได้... พรุ่งนี้ค่อยว่ากัน"]) expect(said(line), line).not.toThrow();
});

describe("the door to Gemini", () => {
  it("stops reading a body with no length as soon as it is too big", async () => {
    let sent = 0;
    let stopped = false;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 65_536;
        controller.enqueue(new Uint8Array(65_536));
      },
      cancel() {
        stopped = true;
      }
    });
    const response = await send(endless);
    expect(response.status).toBe(413);
    expect(stopped).toBe(true);
    expect(sent).toBeLessThan(1_500_000 + 4 * 65_536);
  });

  it("takes only jpeg", async () => {
    for (const type of ["text/plain", "application/json", "image/png", ""]) expect((await send(undefined, "", { "content-type": type })).status, type).toBe(415);
    expect((await send(undefined, "", { "content-type": "image/jpeg; charset=binary" })).status).toBe(503);
  });

  it("turns away pages on other sites, and lets its own page and plain programs through", async () => {
    const from = async (headers: Record<string, string>) => (await send(undefined, "", headers)).status;
    expect(await from({ "sec-fetch-site": "cross-site" })).toBe(403);
    expect(await from({ "sec-fetch-site": "same-site", origin: "https://knotji.dev" })).toBe(403);
    expect(await from({ origin: "https://evil.example", host: "innersky.knotji.dev" })).toBe(403);
    expect(await from({ origin: "https://evil.example", "x-forwarded-host": "innersky.knotji.dev", host: "evil.example" })).toBe(403);
    expect(await from({ origin: "null" })).toBe(403);
    expect(await (await send(undefined, "", { origin: "https://evil.example" })).json()).toEqual({ problem: "origin" });
    expect(await from({ "sec-fetch-site": "same-origin", origin: "https://innersky.knotji.dev" })).toBe(503);
    expect(await from({ "sec-fetch-site": "none" })).toBe(503);
    expect(await from({ origin: "https://innersky.knotji.dev", "x-forwarded-host": "innersky.knotji.dev", host: "localhost:8080" })).toBe(503);
    expect(await from({ origin: "http://localhost" })).toBe(503);
    expect(await from({})).toBe(503);
  });

  it("counts a visitor before reading what they sent", async () => {
    const same = { "x-real-ip": "10.9.9.9" };
    for (let i = 0; i < 8; i++) expect((await send(new Uint8Array(1_500_001), "", same)).status).toBe(413);
    expect((await send(undefined, "", same)).status).toBe(429);
  });

  it("knows a visitor by the address Railway adds last when x-real-ip is missing", async () => {
    expect(visitor(new Headers({ "x-real-ip": "1.1.1.1", "x-forwarded-for": "2.2.2.2" }))).toBe("1.1.1.1");
    expect(visitor(new Headers({ "x-forwarded-for": "6.6.6.6, 2.2.2.2 , 3.3.3.3" }))).toBe("3.3.3.3");
    expect(visitor(new Headers())).toBe("unknown");
    const via = (path: string) => POST(new Request("http://localhost/api/read", { method: "POST", body: new Uint8Array(photo), headers: { "content-type": "image/jpeg", "x-forwarded-for": path } }));
    for (let i = 0; i < 8; i++) expect((await via(`7.7.7.${i}, 10.8.8.8`)).status).toBe(503);
    expect((await via("7.7.7.99, 10.8.8.8")).status).toBe(429);
    expect((await via("10.8.8.8, 10.8.8.7")).status).toBe(503);
  });

  it("lets one visitor ask sixty times a day and no more", () => {
    const start = 5 * 24 * 60 * 60_000;
    const quarter = 15 * 60_000;
    for (let i = 0; i < 60; i++) expect(allowed("daily", 8, start + i * quarter), String(i)).toBe(true);
    expect(allowed("daily", 8, start + 60 * quarter)).toBe(false);
    expect(allowed("daily", 8, start + 23 * 60 * 60_000)).toBe(false);
    expect(allowed("daily", 8, start + 24 * 60 * 60_000)).toBe(true);
    expect(allowed("daily", 8, start + 24 * 60 * 60_000)).toBe(false);
  });

  it("forgets visitors after a day and never remembers more than five thousand", () => {
    const start = 50 * 24 * 60 * 60_000;
    for (let i = 0; i < 5_200; i++) allowed(`crowd ${i}`, 8, start + i);
    expect(visitors()).toBe(5_000);
    expect(allowed("crowd 5199", 1, start + 6_000)).toBe(false);
    allowed("late", 8, start + 25 * 60 * 60_000);
    expect(visitors()).toBe(1);
  });
});

describe("waiting for Gemini", () => {
  it("gives up after twenty seconds in all, whatever the models are doing", async () => {
    vi.useFakeTimers();
    vi.stubEnv("GEMINI_API_KEY", "test");
    const ask = vi.fn(hang);
    vi.stubGlobal("fetch", ask);
    let ended = "";
    const reading = readSky(photo, 0).catch((error) => (ended = error instanceof Busy ? error.message : "other"));
    await vi.advanceTimersByTimeAsync(19_999);
    expect(ended).toBe("");
    await vi.advanceTimersByTimeAsync(1);
    await reading;
    expect(ended).toBe("gemini-3.1-flash-lite: timeout | gemini-3.5-flash-lite: timeout | gemini-3.6-flash: timeout | deadline");
    expect(ask).toHaveBeenCalledTimes(3);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("answers busy from the route at the deadline", async () => {
    vi.useFakeTimers();
    vi.stubEnv("GEMINI_API_KEY", "test");
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(hang));
    const response = send();
    await vi.advanceTimersByTimeAsync(20_100);
    expect((await response).status).toBe(503);
  });

  it("stops asking when the visitor has left", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test");
    const ask = vi.fn(hang);
    vi.stubGlobal("fetch", ask);
    const visitorLeft = new AbortController();
    const reading = readSky(photo, 0, visitorLeft.signal);
    visitorLeft.abort();
    await expect(reading).rejects.toThrow("visitor left");
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("logs the model and a reason, never the sentence or what Google said", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const planted = { ...good, heal: "เหนื่อยเมื่อไหร่ โทร 0812345678 ได้เลย" };
    const ask = vi.fn().mockResolvedValueOnce(reply(planted)).mockResolvedValueOnce(reply(planted)).mockResolvedValueOnce(reply({ error: { message: "SECRET quota text" } }, 429)).mockResolvedValueOnce(new Response("oops <html>", { status: 200 }));
    vi.stubGlobal("fetch", ask);
    expect((await send()).status).toBe(503);
    expect(log.mock.calls).toEqual([["[read]", "gemini-3.1-flash-lite: unusable heal | gemini-3.1-flash-lite: unusable heal | gemini-3.5-flash-lite: http 429 | gemini-3.6-flash: not json"]]);
  });
});

describe("the sky kept on the device", () => {
  const day = 24 * 60 * 60_000;
  it("is dropped after thirty days", () => {
    const now = 1_800_000_000_000;
    expect(stale(now - 29 * day, now)).toBe(false);
    expect(stale(now - 30 * day, now)).toBe(true);
    expect(stale(undefined, now)).toBe(true);
    expect(stale("yesterday", now)).toBe(true);
  });
});

describe("back and forward", () => {
  const told = { sky: "told", back: true } as const;
  it("shows a sky only where one was told and is still kept", () => {
    expect(landing("", true, null)).toBe("home");
    expect(landing("", true, told)).toBe("home");
    expect(landing("#sky", true, null)).toBe("sky");
    expect(landing("#sky", true, told)).toBe("sky");
  });
  it("turns a first step with nothing to show into home", () => {
    expect(landing("#sky", false, null)).toBe("tidy");
    expect(landing("#sky", true, { sky: "pending", back: false })).toBe("tidy");
  });
  it("goes back to its own home from a step that never got its sky, lost it, or only held the saved picture", () => {
    expect(landing("#sky", true, { sky: "pending", back: true })).toBe("back");
    expect(landing("#sky", false, told)).toBe("back");
    expect(landing("#sky", true, { ...told, sheet: true })).toBe("back");
    expect(landing("#sky", true, { sky: "told", back: false, sheet: true })).toBe("back");
  });
  it("reads its own note from the history and ignores the rest", () => {
    expect(placeOf({ __NA: true, innersky: told })).toEqual(told);
    expect(placeOf({ __NA: true })).toBeNull();
    expect(placeOf(null)).toBeNull();
  });
});

it("keeps rude words off the page, even when the photo had one written in it", () => {
  for (const look of ["ฟ้าวันนี้แม่งสวยจริง เมฆลอยช้ามาก", "เมฆก้อนนั้นเหี้ยมากเลย ลอยอยู่ตรงกลางฟ้า", "ป้ายตรงนั้นเขียนว่าควย อยู่ใต้ฟ้าสีส้ม"])
    expect(() => parseAnswer(JSON.stringify({ ...good, look })), look).toThrow();
  expect(() => parseAnswer(JSON.stringify({ ...good, heal: "วันไหนเหนื่อยก็ช่างแม่งบ้างก็ได้ ฟ้ายังอยู่ตรงนี้" }))).toThrow();
  // Everyday words that only look like one.
  for (const look of ["ฝนห่าใหญ่เพิ่งผ่านไป ฟ้ายังชื้นอยู่เลย", "ควายสองตัวยืนอยู่ใต้ฟ้ากว้าง ๆ ไม่รีบไปไหน", "เมฆลอยห่างกันเป็นก้อน ๆ เหมือนต่างคนต่างอยู่"])
    expect(parseAnswer(JSON.stringify({ ...good, look }))?.look, look).toBe(look);
});
