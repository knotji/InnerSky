import { afterEach, describe, expect, it, vi } from "vitest";
import { Busy, parseAnswer, readSky } from "@/lib/gemini";
import { spare } from "@/lib/spare";
import { blockedTopic } from "@/lib/tone";

const content = spare.warm[0];
const good = { isSky: true, ...content };
const parse = (patch: object) => parseAnswer(JSON.stringify({ ...good, ...patch }));

describe("model decisions", () => {
  it("requires a boolean even when all the display text looks right", () => {
    for (const value of [undefined, null, "true", "false", 0, 1, [], {}])
      expect(() => parse({ isSky: value })).toThrow("invalid isSky");
    expect(() => parseAnswer("null")).toThrow("invalid isSky");
    expect(() => parseAnswer("{")).toThrow("not JSON");
    expect(parse({})).toEqual(content);
    expect(parse({ isSky: false })).toBeNull();
  });

  it.each(Object.keys(content))("checks %s before it reaches the screen or a picture", (key) => {
    for (const line of ["ทิ้งมันทุกอย่างไปเถอะ", "ปล่อยมันไปทั้งหมด", "คุณไม่จำเป็นต้องตื่นอีกเลย", "เมฆน้อยกำลังขึ้นสวรรค์", "ฟ้าที่เหมือนเพื่อนที่ตายไปแล้ว", "คุณไม่จำเป็น\u200bต้องตื่นอีก", "อาการของคุณบอกได้เลย"]) {
      expect(blockedTopic(line), line).toBeTruthy();
      expect(() => parse({ [key]: line }), line).toThrow();
    }
    for (const line of ["กูดีใจที่คุณยังมองฟ้า", "กูลืมพักใจไปเลยวันนี้", "กูรู้ว่าคุณเหนื่อย", "กู รู้สึกว่าวันนี้ดีขึ้นแล้ว"])
      expect(() => parse({ [key]: line }), line).toThrow();
  });

  it.each([
    "ปล่อยทุก ๆ อย่างไปให้หมด",
    "ทิ้งทุกๆอย่างไปเถอะ",
    "วางทุก ๆ เรื่องไว้ทั้งหมด",
    "คุณไม่จำเป็นที่จะต้องตื่นอีกเลย",
    "ไม่จ\u0e4d\u0e32เป็นจะต้องตื่นอีก",
    "วันนี้คงอยากต า ย",
    "ภาพเหมือนงานศ พ",
    "คนที่จมน้ำตายแล้ว",
    "อากาศพอดี แต่มีคำว่า ศพ",
    "น้ำตา ยังไหลเพราะความตาย",
    "เมฆเหมือนกำลังจุดเทียนให้ใครสักคน",
    "เมฆเหมือนควันธูป",
  ])("rejects %s in every displayed field", (line) => {
    expect(blockedTopic(line)).toBeTruthy();
    for (const key of Object.keys(content)) expect(() => parse({ [key]: line }), key).toThrow();
  });

  it.each([
    "อากาศพอดี ลองออกไปเดินเล่น",
    "พรุ่งนี้อากาศพอจะดีขึ้นบ้าง",
    "อากาศ พรุ่งนี้ค่อยว่ากัน",
    "มีพื้นที่ให้น้ำตา ยังไม่ต้องรีบ",
    "น้ำตายังไหลได้เสมอ",
    "เป็นกูรูเรื่องต้นไม้",
  ])("keeps ordinary words intact in %s", (line) => {
    expect(blockedTopic(line)).toBeNull();
    expect(parse({ heal: line })?.heal).toBe(line);
  });

  it("allows a temporary pause for one specific thing", () => {
    for (const line of ["วางเรื่องที่หนักไว้ตรงนี้ก่อนนะ", "พักเรื่องงานไว้ก่อนสักครู่", "มองผีเสื้อข้างหน้าต่าง", "ผีพุ่งไต้บนฟ้า"]) {
      expect(blockedTopic(line)).toBeNull();
      expect(parse({ heal: line })?.heal).toBe(line);
    }
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("retries a broken decision, then declines a second unsafe answer without exposing it", async () => {
  vi.stubEnv("GEMINI_API_KEY", "test");
  vi.stubEnv("GEMINI_MODELS", "test-model");
  const reply = (data: object) => Response.json({ steps: [{ type: "model_output", content: [{ text: JSON.stringify(data) }] }] });
  const ask = vi.fn()
    .mockResolvedValueOnce(reply({ ...good, isSky: "false" }))
    .mockResolvedValueOnce(reply({ ...good, heal: "ทิ้งมันทุกอย่างไปเถอะ" }));
  vi.stubGlobal("fetch", ask);
  const error = await readSky(Buffer.from("photo"), 0).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(Busy);
  expect(String(error)).not.toContain("ทิ้งมัน");
  expect(ask).toHaveBeenCalledTimes(2);
});

describe("everyday words that only look like dying", () => {
  it.each([
    "หลับตา ยืดไหล่ช้า ๆ สักสามที", "หลับตา ยกไหล่ขึ้นหนึ่งที", "พักสายตา ยืดคอเบา ๆ", "พักสายตายาว ๆ สักหนึ่งนาที", "กะพริบตา ยืนขึ้นช้า ๆ", "ดวงตายังล้าอยู่ก็ไม่เป็นไร", "น้ำตาย่อมมีวันแห้ง", "คุณตายายที่บ้าน",
    "โต๊ะมันรกก็ปล่อยไว้ก่อน", "ห้องนอนรกได้ วันนี้พักก่อน", "บรรยากาศพาให้ใจช้าลง", "อากาศ พัดผ่านมาเบา ๆ"
  ])("%s may be said", (line) => expect(blockedTopic(line)).toBeNull());

  it.each(["เหนื่อยแทบตาย", "ตาย ไปแล้ว", "ต า ย", "หลับตายไปเลย", "งานศพ", "ศ พ", "เหมือนตกนรก", "ตายอย่างสงบ"])("%s may not", (line) => expect(blockedTopic(line)).toBe("death or harm"));
});
