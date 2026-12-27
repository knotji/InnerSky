import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { rude } from "./rude";

describe("rude words", () => {
  it.each([
    "ควย",
    "ค ว ย",
    "ค.ว.ย",
    "ควววย",
    "ค*ย",
    "ไอ้เหี้ย",
    "เหี้ยมาก",
    "เหี้ยยยย",
    "เ*ี้ย",
    "เชี่ย",
    "เชี่ยเอ้ย",
    "เย็ดแม่",
    "หี",
    "อีสัส",
    "ไอ้สัตว์",
    "ไอสัด",
    "สัสเอ้ย",
    "แม่งเหนื่อย",
    "แม่งอะไรวะ",
    "เเม่ง",
    "แม่\u200bง",
    "มึงนั่นแหละ",
    "กูเหนื่อย",
    "กูดีใจที่คุณยังมองฟ้า",
    "กูลืมพักใจไปเลยวันนี้",
    "กู ลองใหม่",
    "กูรู้ว่าคุณเหนื่อย",
    "กู รู้สึกว่าวันนี้ดีขึ้นแล้ว",
    "กู\u200bรู้",
    "เกื้อกูลกัน แต่กูดีใจ",
    "ช่างแม่ง",
    "อีดอก",
    "ดอกทอง",
    "อีกะหรี่",
    "ฉิบหาย",
    "ชิบหายแล้ว",
    "ไอ้ควาย",
    "อีบ้า",
    "สันดานเสีย",
    "เฮงซวย",
    "หน้าส้นตีน",
    "เสือกเรื่องคนอื่น",
    "อย่าเสือก",
    "อย่าเสือกเรื่องคนอื่น",
    "เสือกระโดด แต่อย่าเสือกเรื่องคนอื่น",
    "อย่าเสือกรู้ดี",
    "พ่องตาย",
    "ไปแดกข้าว",
    "what the fuck",
    "fuuuck",
    "f*ck",
    "motherfucker",
    "this is bullshit",
    "shit",
    "bitch",
    "asshole",
    "wtf",
    "kuy"
  ])("%s is one", (text) => expect(rude(text)).toBe(true));

  it.each([
    "เหนื่อยก็คือเหนื่อย ไม่ต้องมีเหตุผลก็ได้ นั่งตรงนี้ก่อนนะ",
    "เมฆบังแดดไว้ตั้งครึ่ง แต่แสงก็ยังหาทางออกมาจนได้",
    "หีบเพลงเก่า",
    "ดอกไม้เหี่ยวไปบ้างแล้ว",
    "โหดเหี้ยมเกินไป",
    "คลื่นเหียนมาทั้งวัน",
    "บ้านนี้เฮี้ยนมาก",
    "คนที่เชี่ยวชาญ",
    "น้ำเชี่ยวหน้าฝน",
    "สัดส่วนกำลังดี",
    "วันนี้แม่งานยุ่ง",
    "แม่ง่วงแล้ว",
    "แม่งอนอยู่",
    "พ่องานเยอะ",
    "กู้เงินมาเปิดร้าน",
    "ทั้งตระกูล",
    "เกื้อกูลกัน",
    "ผักกูดริมลำธาร",
    "เที่ยวเกาะกูดกัน",
    "กูด",
    "กูรูด้านการปลูกต้นไม้",
    "เป็นกูรูเรื่องต้นไม้",
    "ค้นในกูเกิล",
    "ควายกลางทุ่ง",
    "แกงกะหรี่",
    "ผงกะหรี่",
    "กะหรี่ปั๊บ",
    "ดอกทองกวาว",
    "ฝนห่าใหญ่",
    "อยู่ห่างกัน",
    "เสือกสนอยู่ในใจ",
    "เมฆรูปเสือกับกระต่าย",
    "เสือกำลังนอน",
    "เมฆเหมือนเสือกระโดดข้ามน้ำ",
    "วันนี้ไปเข้าค่ายลูกเสือกลางป่า",
    "เห็นเสือกลางป่า",
    "เมฆเหมือนเสือกอดกัน",
    "พูดแดกดัน",
    "พักชั่วคราว",
    "เข้าเวรดึก",
    "อีกดอกหนึ่ง",
    "วงจรอุบาทว์ของคนติดกาแฟ",
    "a shift at work",
    "my account",
    "class is over",
    "Scunthorpe",
    "my mother feels tired",
    "Fukuoka"
  ])("%s is not", (text) => expect(rude(text)).toBe(false));

  it("lets the two blunt words for you and me pass only where the site asks for it", () => {
    for (const text of ["ส่วนกูไม่มี", "มึงดูฟ้าดิ", "กูรู้สึก"]) expect([rude(text), rude(text, true)]).toEqual([true, false]);
    expect(rude("แม่งสวยว่ะมึง", true)).toBe(true);
  });
});

describe("the site's own words", () => {
  // Every file that can put words on a screen. The two left out are lists of words to look for in what a visitor typed.
  const files = ["app", "components", "lib", "src", "public"]
    .filter((folder) => fs.existsSync(folder))
    .flatMap((folder) => fs.readdirSync(folder, { recursive: true }).map((file) => path.join(folder, String(file))))
    .filter((file) => /\.(tsx?|json|webmanifest|html)$/.test(file) && !/\.test\.ts$|[\\/](rude|help)\.ts$/.test(file));

  it("hold no rude word", () => {
    expect(files.length).toBeGreaterThan(8);
    // Line by line, or the end of one sentence and the start of the next could read as a word neither of them holds.
    const bad = files.flatMap((file) =>
      fs
        .readFileSync(file, "utf8")
        .split("\n")
        .flatMap((line, at) => (rude(line) ? [`${file}:${at + 1}`] : []))
    );
    expect(bad).toEqual([]);
  });
});
