import { readFileSync } from "node:fs";
import { loadImage, createCanvas } from "@napi-rs/canvas";
import { afterEach, describe, expect, it, vi } from "vitest";
import manifest from "@/app/manifest";
import { POST } from "@/app/api/read/route";
import { COLS, ROWS, contrast, tintFrom } from "@/lib/colour";
import { parseAnswer } from "@/lib/gemini";
import { allowed } from "@/lib/limit";
import { spare } from "@/lib/spare";

const photo = readFileSync("public/skies/dusk.jpg");
const good = { isSky: true, name: "ฟ้าที่ยังไม่รีบสว่าง", step: "ยืนตรงที่มีแดดสักหนึ่งนาที", look: "เมฆบังแดดไว้ตั้งครึ่ง แต่แสงก็ยังออกมาได้", heal: "วันนี้คุณยังไม่สว่างเต็มที่ก็ไม่เป็นไร" };
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(status === 200 ? { steps: [{ type: "thought" }, { type: "model_output", content: [{ type: "text", text: JSON.stringify(body) }] }] } : body), { status });
let visitor = 0;
const send = (body: BodyInit = new Uint8Array(photo), query = "", ip = `10.0.0.${++visitor}`) =>
  POST(new Request(`http://localhost/api/read${query}`, { method: "POST", body, headers: { "x-real-ip": ip } }));

afterEach(() => {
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
