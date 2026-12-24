import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "ไม่พบหน้านี้" };

/** An address that leads nowhere: say so in Thai, and show the way home. */
export default function NotFound() {
  return (
    <div className="stage">
      <main className="about">
        <h1>ไม่พบหน้านี้</h1>
        <p>ลิงก์อาจพิมพ์ผิดหรือถูกย้ายไปแล้ว กลับไปหน้าแรกแล้วโยนฟ้าได้เลยนะ</p>
        <div className="row">
          <Link className="go" href="/">
            ไปหน้าแรก
          </Link>
        </div>
      </main>
    </div>
  );
}
