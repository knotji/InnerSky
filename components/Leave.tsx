"use client";

import { useState, useSyncExternalStore } from "react";
import { browserName, inApp, wayOut } from "@/lib/inapp";

const never = () => () => {};

/** Which app this page is open inside, or null in a real browser, in the installed app and on the server. */
export function useInApp() {
  const agent = useSyncExternalStore(
    never,
    () => navigator.userAgent,
    () => ""
  );
  if (!agent) return null;
  const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return inApp(agent, standalone);
}

/**
 * Shown only inside another app's browser, before the visitor makes anything: those browsers often cannot save a
 * picture, and what was made here does not follow the visitor to the real browser.
 */
export default function Leave() {
  const here = useInApp();
  const [said, setSaid] = useState<"" | "copied" | "address" | "stuck">("");
  if (!here) return null;
  const url = location.origin + location.pathname + location.search;
  const out = wayOut(url, here);
  // Thai words join each other, a foreign name stands apart.
  const name = here.system === "ios" ? " Safari " : browserName(here);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setSaid("copied");
    } catch {
      setSaid("address");
    }
  };
  // Some apps and older iPhones ignore the link. If this page is still in front a moment later, say what else works.
  const leave = () => setTimeout(() => document.visibilityState === "visible" && setSaid((now) => now || "stuck"), 1800);
  return (
    <div className="leave">
      <p>{`ตอนนี้เปิดอยู่ใน${here.app ? ` ${here.app}` : "แอปอื่น"} ภาพที่ได้อาจเก็บลงเครื่องไม่ได้ เปิดใน${name}ก่อนจะเก็บได้ง่ายกว่า`}</p>
      <div className="row">
        {out && (
          <a className="quiet lit" href={out} onClick={leave}>
            {`เปิดใน${name}`.trim()}
          </a>
        )}
        <button className="quiet" onClick={() => void copy()}>
          ก๊อปลิงก์
        </button>
      </div>
      <p role="status">
        {said === "copied" && `ก๊อปแล้ว เอาไปวางใน${name}ได้เลย`}
        {said === "stuck" && `ถ้ายังไม่เปิด กดก๊อปลิงก์ แล้วเอาไปวางใน${name}นะ`}
        {said === "address" && <span className="address">{url}</span>}
      </p>
    </div>
  );
}
