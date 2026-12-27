/**
 * Rude words. Nothing with one of these goes on a screen or a saved picture, whoever wrote the sentence.
 * The same file sits in each of the sites. A change here belongs in all of them.
 */

// People who want to slip one through pull the letters apart, stretch them, or hide one behind a star.
const squeeze = (text: string) =>
  text
    .normalize("NFC")
    .toLowerCase()
    .replace(/เเ/g, "แ")
    .replace(/[\s\u200b-\u200d\u2060\ufeff.\-·•]+/g, "")
    .replace(/([\u0e30-\u0e3a\u0e40-\u0e44\u0e47-\u0e4e])\1+/g, "$1")
    .replace(/(\D)\1{2,}/g, "$1");

// Each line is written so the everyday word that looks like it still passes: the word after the "not" is that neighbour.
const THAI = [
  "คว+ย",
  "ค[*_]+ย",
  // เหี่ยว is wilted, โหดเหี้ยม is cruel, คลื่นเหียน is seasick.
  "เหี้+ย(?!ม(?!า))",
  "เหี[๊่]ย(?!ว)",
  "เ[*_]+ี้ย",
  "เห[*_]+ย",
  "เฮี้ย(?!น)",
  // เชี่ยวชาญ, น้ำเชี่ยว
  "เชี่ย(?!ว)",
  "เชี[้๊]ย",
  "เชร็ด",
  "เย[็๊]ด",
  // หีบ is a box, and the two above have the same letters inside.
  "(^|[^เ])หี(?![บ่้๊๋])",
  "จิ๋ม",
  "แตด",
  "กระโปก",
  "เงี่ยน",
  "สั+ส(?!ดี)",
  // สัดส่วน is a proportion.
  "(ไอ้?|อี)สั[สดต]",
  "สัดเอ[้๊]ย",
  // แม่งาน, แม่ง่วง, แม่งอน: a mother who is busy, sleepy or sulking.
  "แม่+ง(?![า่้ีูุั]|อ[แน])",
  "แมร่ง",
  "พ่อง(?![า่้ีูุั]|อ[แน])",
  "(ไอ้|อี)(เวร|ควาย|บ้า|โง่|ชั่ว|ระยำ|หน้า|ห่า|เปรต|ขี้|ดอก|ตัว|ชาติ|สันดาน|หมา|ลูก|ปัญญา|อ้วน|แก่|ตุ๊ด|เตี้ย)",
  // ดอกทองกวาว is a flower.
  "ดอกทอง(?!กวาว)",
  // แกงกะหรี่ and ผงกะหรี่ are curry, กะหรี่ปั๊บ is a curry puff.
  "(^|[^ง])กะหรี่(?!ปั๊บ)",
  "[ฉช]ิ[บป]หาย",
  "สันดาน",
  "ระยำ",
  "เฮงซวย",
  "ส้นตีน",
  "หน้าตัวเมีย",
  "หน้าด้าน",
  "ตอแหล",
  "สถุน",
  "ถ่อย",
  "จัญไร",
  "อัปรีย์",
  // วงจรอุบาทว์ is a vicious circle.
  "(^|[^ร])อุบาทว์",
  "ทุเรศ",
  "ชาติ(หมา|ชั่ว)",
  // เสือกสน and เสือกไส are distinct words. In เสือกำลัง, เสือกระโดด, เสือกลางป่า and เสือกอดกัน the ก starts the next word.
  "เสือก(?![\\u0e30-\\u0e3a\\u0e47-\\u0e4e]|สน|ไส|ระโดด|ลาง|อด)",
  "เสร่อ",
  "กระแดะ",
  // แดกดัน is to be sarcastic.
  "แดก(?!ดัน)",
  "ห่า(เหว|ราก)",
  "หำ"
];

// How close friends call each other, and rude to anyone else. ThreadMood writes in that voice on purpose. The healing sites never do.
// กู้ is to borrow, ตระกูล is a family, and Google is spelled กูเกิล.
// Match the whole exception. The tone mark in รู้ distinguishes กูรู้ from กูรู.
const ORDINARY = /(?:ตระ|เกื้อ)กูล|(?:ผัก|เกาะ)กูด/g;
const BLUNT = ["มึ+ง", "เมิง", "กู(?![้๊่๋]|เกิล|รู(?![่้๊๋])|ปรี|ด$)"];

// Latin letters, for the sites that let them through. A letter before the word means it is some other word.
const LATIN = ["f+u+c+k", "f[*_]+c?k", "(^|[^a-z])fu?k(?![a-z])", "(^|[^a-z])(bull)?sh+i+t", "b+i+t+c+h", "(^|[^a-z])cunt", "a+s+s+h+o+l+e", "(dumb|jack)ass", "dickhead", "(^|[^a-z])(wtf|stfu|kuy|khuy|kvy)(?![a-z])"];

const THAI_WORDS = new RegExp(THAI.join("|"));
const BLUNT_WORDS = new RegExp(BLUNT.join("|"));
const LATIN_WORDS = new RegExp(LATIN.join("|"));

/** True when the text holds a rude word, however it is spaced or stretched. `amongFriends` lets กู and มึง pass, nothing else. */
export const rude = (text: string, amongFriends = false) => {
  const thai = squeeze(text);
  return (
    THAI_WORDS.test(thai) ||
    (!amongFriends && BLUNT_WORDS.test(thai.replace(ORDINARY, " "))) ||
    // English keeps its spaces: they are what tells a word from the middle of another one.
    LATIN_WORDS.test(text.normalize("NFKC").toLowerCase().replace(/[\u200b-\u200d\u2060\ufeff]/g, "").replace(/(\D)\1{2,}/g, "$1"))
  );
};
