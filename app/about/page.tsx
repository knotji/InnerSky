import type { Metadata } from "next";
import Link from "next/link";
import { siteName, studio } from "@/lib/site";
import { th } from "@/lib/thai";

const title = `${siteName}คืออะไร ใช้ยังไง และรูปของคุณไปไหนบ้าง`;
const description = "ฟ้าข้างในเป็นเว็บเล็ก ๆ ที่เขียนประโยคฮีลใจจากรูปท้องฟ้าของคุณ อ่านว่าใช้ยังไง ใครเป็นคนเขียนประโยค และรูปของคุณถูกเก็บไว้ที่ไหน";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/about" },
  openGraph: { title, description, siteName, url: "/about", locale: "th_TH", type: "article", images: [{ url: "/preview.jpg", width: 1200, height: 630, alt: siteName }] },
  twitter: { card: "summary_large_image", title, description, images: ["/preview.jpg"] }
};

export default function About() {
  return (
    <div className="stage">
      <main className="about">
        <h1>{`${siteName}คืออะไร`}</h1>
        <p>{th("ฟ้าข้างในเป็นเว็บเล็ก ๆ สำหรับวันที่อยากพักใจ คุณโยนรูปท้องฟ้ามาหนึ่งรูป แล้วจะได้ประโยคสั้น ๆ ที่เขียนจากฟ้าผืนนั้น ทั้งสี แสง และเมฆที่อยู่ในรูป เผื่อใจจะเบาลงสักนิด")}</p>

        <h2>ใช้ยังไง</h2>
        <ol>
          <li>ถ่ายฟ้าตอนนี้ หรือเลือกรูปฟ้าที่มีอยู่ในเครื่อง</li>
          <li>รอสักครู่ แล้วอ่านว่าฟ้าผืนนี้เป็นยังไง อยากฟังอีกแบบก็เลือกได้</li>
          <li>เก็บเป็นภาพขนาดสตอรี่ไว้ดูเอง หรือส่งให้คนที่คิดถึง</li>
        </ol>

        <h2>รูปของคุณไปไหนบ้าง</h2>
        <p>{th("เราไม่เก็บรูปของคุณไว้ที่เรา รูปล่าสุดจะอยู่ในเครื่องของคุณเท่านั้น และลบได้เสมอ ส่วน Gemini ของ Google จะช่วยดูรูป ซึ่ง Google อาจเก็บไว้พัฒนาบริการ เลือกรูปที่มีแต่ฟ้า ไม่ติดหน้าใครนะ")}</p>

        <h2>ใครเขียนประโยค</h2>
        <p>{th("ประโยคส่วนใหญ่ Gemini ของ Google เขียนจากฟ้าในรูป ถ้าตอนนั้นดูรูปให้ไม่ได้ เราจะหยิบประโยคที่เราเขียนไว้เองมาให้ตามสีของฟ้า ทั้งหมดตั้งใจให้เป็นเพื่อน ไม่ได้ตัดสินว่าคุณเป็นยังไง และไม่ใช่การรักษา")}</p>

        <h2>ต้องจ่ายไหม</h2>
        <p>{th("ไม่ต้องจ่าย และไม่ต้องสมัครอะไร เปิดแล้วโยนฟ้ามาได้เลย")}</p>

        <div className="row">
          <Link className="go" href="/">
            ไปโยนฟ้า
          </Link>
        </div>
        <p className="tiny">
          ถ้าใจหนักจนอยากมีคนฟัง สายด่วนสุขภาพจิต <a href="tel:1323">1323</a> ฟรี ทั้งวันทั้งคืน
        </p>
        <p className="tiny">
          ทำโดย <a href={studio.url}>{studio.name}</a>
        </p>
      </main>
    </div>
  );
}
