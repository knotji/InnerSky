// Server-only. The live tone check runs these same rules before checking style.
// A vowel or tone mark after the last letter means that letter starts the next word: ดวงตายัง, หลับตายืด and ตายาย are
// about eyes and grandparents. มันรก and ห้องนอนรก are only untidy.
const DEATH = /ตาย(?![\u0e31-\u0e3a\u0e47-\u0e4e])|ฆ่า|กรีด|ทำร้าย|ศพ(?![\u0e31-\u0e3a\u0e47-\u0e4e])|ผี(?!เสื้อ|พุ่ง)|วิญญาณ|(?<!ั|นอ)นรก|ขึ้นสวรรค์/;
// Spaces are taken out to catch letters pulled apart on purpose. These words end before the space, so what follows is another word:
// "หลับตา ยกไหล่ขึ้น", "บรรยากาศ พอดี".
const ORDINARY = /(อา|ยา)กาศ(?=\s*พ)|(น้ำ|สาย|ดวง|หลับ|ลืม|พริบ|หาง|ขอบ|เปลือก|หน้า)ตา(?=\s+ย)/g;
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
