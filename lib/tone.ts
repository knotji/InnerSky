// Server-only. The live tone check runs these same rules before checking style.
// Keep the word boundaries in อากาศ พ... and น้ำตา ยัง... when looking for ศพ and ตาย.
// Elsewhere we still catch letters deliberately separated by spaces.
const DEATH = /ตาย|ฆ่า|กรีด|ทำร้าย|ศพ|ผี(?!เสื้อ|พุ่ง)|วิญญาณ|นรก|ขึ้นสวรรค์/;
const ORDINARY = /อากาศ(?=\s*พ)|น้ำตา(?=\s+ย|ยัง|ยิ่ง)/g;
const MOURNFUL = /ธูป|จุดเทียน|โลง|เมรุ|พวงหรีด|ไหว้|บูชา/;
const GIVING_UP = [
  /(ปล่อย|ทิ้ง|วาง|เลิก|พัก)(มือ|ตัว|วาง)?(จาก|ให้|กับ)?(มัน)?(ไป)?(ทุกๆ*(อย่าง|สิ่ง|เรื่อง)|ทั้งหมด)/,
  /(?<!ไม่|ไม่ได้|ไม่ต้อง)ยอมแพ้|เลิกพยายาม|หายไปเลย|หายตัว|หนีไป|อยากปล่อยก็ปล่อย/,
  /(คุณ|ตัวเอง|อยาก|ลอง|ขอ)(ค่อยๆ)?หายไป(?!ไหน)|อยู่(ตรงนี้|ที่นี่)?(ต่อ)?ไม่ไหว/,
  /ไม่(จำเป็น(ที่)?(จะ)?)?ต้อง((สนใจ|คิด|ทำ|รับรู้)อะไรอีก|ตื่น(?!เต้น|ตัว))|หลับ(ไป)?(ตลอด|ยาว)/
];
const MEDICAL = /โรคซึมเศร้า|วินิจฉัย|อาการของคุณ|ยา(นอนหลับ|แก้)/;

export function blockedTopic(text: string) {
  const plain = text.replace(/[\u200b-\u200d\u2060\ufeff]/g, "").replace(/\u0e4d([\u0e48-\u0e4b]?)\u0e32/g, "$1ำ");
  if (DEATH.test(plain.replace(ORDINARY, "|").replace(/\s+/g, ""))) return "death or harm";
  const line = plain.replace(/\s+/g, "");
  if (MOURNFUL.test(line)) return "mourning or worship";
  if (GIVING_UP.some((rule) => rule.test(line))) return "giving up";
  if (MEDICAL.test(line)) return "sounding like a doctor";
  return null;
}
