"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Install, { useOffline } from "@/components/Install";
import type { Reading } from "@/lib/gemini";
import { drawCard, forAi, open, type Photo } from "@/lib/photo";
import { spare } from "@/lib/spare";
import { th } from "@/lib/thai";
import { voices } from "@/lib/voices";

type Told = Reading & { why?: "busy" | "often" | "offline" };
type Kept = { photo: Photo; told: Told; voice: number; day: number };
type Phase = "home" | "looking" | "told" | "voices" | "nosky";

const LAST = "innersky.last";
const LEAST_WAIT = 2400;
const WHY = {
  busy: "ตอนนี้ยังดูฟ้าผืนนี้ให้ไม่ได้ เลยหยิบประโยคที่เราเขียนไว้มาให้ก่อน",
  often: "โยนมาหลายผืนเลย ขอพักสักสิบนาทีนะ ระหว่างนี้หยิบประโยคที่เราเขียนไว้มาให้ก่อน",
  offline: "ตอนนี้ไม่มีเน็ต เลยหยิบประโยคที่เราเขียนไว้มาให้ก่อน"
};
const HOME = {
  night: { src: "/skies/night.jpg", page: "#1c2440", ink: "#f5f1e8" },
  dusk: { src: "/skies/dusk.jpg", page: "#f7d9c1", ink: "#2f2440" },
  noon: { src: "/skies/noon.jpg", page: "#d3e6f3", ink: "#12304c" }
};
type Hour = keyof typeof HOME;

const read = (): Kept | null => {
  try {
    const kept: Kept | null = JSON.parse(localStorage.getItem(LAST) ?? "null");
    return kept?.told.name ? kept : null;
  } catch {
    return null;
  }
};
const keep = (last: Kept) => {
  try {
    localStorage.setItem(LAST, JSON.stringify(last));
  } catch {
    /* no room or private mode: the picture on screen still works */
  }
};
const dateOf = (day: number) => new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "long", year: "numeric" }).format(day);

/** Breaks lines only between phrases, never inside one. */
const Phrases = ({ children }: { children: string }) =>
  th(children)
    .split(" ")
    .map((phrase, index) => (
      <span key={index}>
        <span className="phrase">{phrase}</span>{" "}
      </span>
    ));

export default function Sky() {
  const [phase, setPhase] = useState<Phase>("home");
  const [hour, setHour] = useState<Hour | null>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [told, setTold] = useState<Told | null>(null);
  const [voice, setVoice] = useState(0);
  const [day, setDay] = useState(0);
  const [last, setLast] = useState<Kept | null>(null);
  const [problem, setProblem] = useState("");
  const [over, setOver] = useState(false);
  const asking = useRef<AbortController | null>(null);
  const main = useRef<HTMLElement>(null);
  useOffline();

  const show = useCallback((kept: Kept) => {
    setPhoto(kept.photo);
    setTold(kept.told);
    setVoice(kept.voice);
    setDay(kept.day);
    setPhase("told");
  }, []);

  // The address holds #sky while a photo is open, so the phone's back button leads home and a refresh keeps the words.
  useEffect(() => {
    const now = new Date().getHours();
    setHour(now < 6 || now >= 19 ? "night" : now < 8 || now >= 16 ? "dusk" : "noon");
    const follow = () => {
      asking.current?.abort();
      const kept = read();
      setLast(kept);
      setProblem("");
      if (location.hash === "#sky" && kept) show(kept);
      else setPhase("home");
    };
    follow();
    addEventListener("popstate", follow);
    return () => removeEventListener("popstate", follow);
  }, [show]);

  useEffect(() => {
    scrollTo(0, 0);
    main.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  }, [phase]);

  const ask = useCallback(async (from: Photo, how: number) => {
    asking.current?.abort();
    const stop = (asking.current = new AbortController());
    setVoice(how);
    setTold(null);
    setPhase("looking");
    const settle = new Promise((resolve) => setTimeout(resolve, LEAST_WAIT));
    let answer: Told | null;
    const instead = (why: Told["why"]) => {
      const lines = spare[from.tint.kind];
      return { ...lines[Math.floor(Math.random() * lines.length)], why };
    };
    try {
      const response = await fetch(`/api/read?voice=${how}`, {
        method: "POST",
        headers: { "Content-Type": "image/jpeg" },
        body: await forAi(from),
        signal: stop.signal
      });
      const body = await response.json();
      answer = response.ok ? (body.isSky === false ? null : body) : instead(response.status === 429 ? "often" : "busy");
    } catch {
      answer = instead(navigator.onLine ? "busy" : "offline");
    }
    await settle;
    if (stop.signal.aborted) return;
    if (!answer) return setPhase("nosky");
    const kept = { photo: from, told: answer, voice: how, day: Date.now() };
    keep(kept);
    show(kept);
  }, [show]);

  const toss = useCallback(
    async (src: string) => {
      try {
        const next = await open(src);
        setProblem("");
        setPhoto(next);
        if (location.hash !== "#sky") history.pushState(null, "", "#sky");
        await ask(next, 0);
      } catch {
        setProblem("รูปนี้เปิดไม่ได้ ลองเลือกอีกใบนะ แบบ jpg หรือ png");
      }
    },
    [ask]
  );

  const take = useCallback(
    async (file?: File | null) => {
      if (!file) return;
      const src = URL.createObjectURL(file);
      await toss(src);
      URL.revokeObjectURL(src);
    },
    [toss]
  );

  useEffect(() => {
    const drag = (event: DragEvent) => {
      if (!event.dataTransfer?.types.includes("Files")) return;
      event.preventDefault();
      setOver(event.type === "dragover");
      if (event.type === "drop") void take(event.dataTransfer.files[0]);
    };
    const names = ["dragover", "dragleave", "drop"] as const;
    names.forEach((name) => addEventListener(name, drag));
    return () => names.forEach((name) => removeEventListener(name, drag));
  }, [take]);

  const pick = (label: string, className: string, camera = false) => (
    <label className={className}>
      {label}
      <input
        type="file"
        accept="image/*"
        capture={camera ? "environment" : undefined}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          void take(file);
        }}
      />
    </label>
  );
  const home = () => {
    history.pushState(null, "", "/");
    setLast(read());
    setPhase("home");
  };

  const at = phase === "home" ? HOME[hour ?? "dusk"] : { src: photo!.src, ...photo!.tint };
  const shape = phase === "home" ? 0.72 : photo!.width / photo!.height;
  return (
    <div className={hour ? "stage" : "stage early"} style={{ "--page": at.page, "--ink": at.ink, "--shape": shape } as CSSProperties}>
      <div className="photo">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={phase === "home" ? "home" : at.src} className={phase === "looking" ? "toss" : undefined} src={at.src} alt={phase === "home" ? "" : "ฟ้าของคุณ"} />
      </div>
      <main ref={main}>
        {phase === "home" && (
          <>
            <h1 tabIndex={-1}>{over ? "ปล่อยลงมาได้เลย" : "วันนี้ฟ้าเป็นยังไงบ้าง"}</h1>
            <p className="lead">
              <Phrases>โยนรูปฟ้าของคุณมา เดี๋ยวเล่าให้ฟังว่าฟ้าผืนนี้เป็นยังไง เผื่อใจจะเบาลงสักนิด</Phrases>
            </p>
            <div className="row">
              {pick("ถ่ายฟ้าตอนนี้", "go phone", true)}
              {pick("เลือกรูปฟ้า", "quiet phone")}
              {pick("เลือกรูปฟ้า", "go desk")}
            </div>
            <div className="row">
              {last ? (
                <button className="quiet" onClick={() => (history.pushState(null, "", "#sky"), show(last))}>
                  ดูฟ้าผืนล่าสุด
                </button>
              ) : (
                <button className="quiet" onClick={() => void toss(at.src)}>
                  ยังไม่มีรูป ลองฟ้าผืนนี้ก่อน
                </button>
              )}
            </div>
            {problem && (
              <p className="note" role="alert">
                {problem}
              </p>
            )}
            <p className="note">
              <Phrases>เราไม่เก็บรูปของคุณ แต่จะส่งให้ Gemini ของ Google ช่วยดู ซึ่ง Google อาจเก็บไว้พัฒนาบริการ เลือกรูปที่มีแต่ฟ้า ไม่ติดหน้าใครนะ</Phrases>
            </p>
          </>
        )}

        {phase === "looking" && <Looking />}

        {phase === "told" && told && photo && (
          <>
            <h1 tabIndex={-1} className="told">
              <span className="name">{th(told.name)}</span>
              <span className="look">
                <Phrases>{told.look}</Phrases>
              </span>
              <span className={told.heal.length > 64 ? "heal long" : "heal"}>
                <Phrases>{told.heal}</Phrases>
              </span>
            </h1>
            {told.why && <p className="note">
                <Phrases>{WHY[told.why]}</Phrases>
              </p>}
            <Keep key={told.heal} photo={photo} told={told} date={dateOf(day)}>
              {told.why ? (
                <button className="quiet" onClick={() => void ask(photo, voice)}>
                  ลองดูฟ้าอีกครั้ง
                </button>
              ) : (
                <button className="quiet" onClick={() => setPhase("voices")}>
                  ฟังอีกแบบ
                </button>
              )}
              <button className="quiet" onClick={home}>
                โยนฟ้าผืนใหม่
              </button>
            </Keep>
            <div className="after">
              <h2>สิ่งเล็ก ๆ สำหรับวันนี้ ถ้าพอมีแรง</h2>
              <p className="step">
                <Phrases>{told.step}</Phrases>
              </p>
              <Install />
              <p className="note">
                <Phrases>ถ้าช่วงนี้ใจหนักจนอยากมีคนฟัง</Phrases>
                <span className="phrase">
                  โทร <a href="tel:1323">1323</a> ได้เลยนะ
                </span>{" "}
                <Phrases>สายด่วนสุขภาพจิต ฟรี ทั้งวันทั้งคืน</Phrases>
              </p>
              <p className="note">
                <Phrases>{`${told.why ? "ประโยคข้างบนเราเขียนเอง เลือกให้ตามสีของฟ้า" : "ประโยคข้างบน Gemini เขียนจากฟ้าในรูป"} ตั้งใจให้เป็นเพื่อน ไม่ได้ตัดสินว่าคุณเป็นยังไง`}</Phrases>
              </p>
            </div>
          </>
        )}

        {phase === "voices" && photo && (
          <>
            <h1 tabIndex={-1} className="small">
              อยากฟังแบบไหน
            </h1>
            <div className="voices">
              {voices.map(({ name }, index) => (
                <button key={name} onClick={() => void ask(photo, index)}>
                  {th(name)}
                </button>
              ))}
            </div>
            <button className="quiet" onClick={() => setPhase("told")}>
              กลับไปประโยคเดิม
            </button>
          </>
        )}

        {phase === "nosky" && (
          <>
            <h1 tabIndex={-1}>ยังไม่เห็นฟ้าในรูปนี้เลย</h1>
            <p className="lead">
              <Phrases>ลองเงยหน้าสักนิด แล้วถ่ายมาอีกใบนะ เมฆ แสง หรือวิวไกล ๆ ก็ได้</Phrases>
            </p>
            <div className="row">
              {pick("ถ่ายฟ้าตอนนี้", "go phone", true)}
              {pick("เลือกรูปอื่น", "quiet phone")}
              {pick("เลือกรูปอื่น", "go desk")}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function Looking() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 5000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <h1 tabIndex={-1} className="small" role="status">
      <span key={String(slow)} className="soft">
        {slow ? "ขอดูอีกนิดนะ ระหว่างนี้หายใจช้า ๆ ไปด้วยกัน" : "กำลังมองฟ้าของคุณอยู่"}
      </span>
    </h1>
  );
}

function Keep({ photo, told, date, children }: { photo: Photo; told: Told; date: string; children: React.ReactNode }) {
  const [file, setFile] = useState<File | null>(null);
  const [showing, setShowing] = useState("");

  // Ready before the tap: phones only open the share sheet straight after one.
  useEffect(() => {
    let here = true;
    drawCard(photo, told, date)
      .then((blob) => here && setFile(new File([blob], "fah-khang-nai.jpg", { type: "image/jpeg" })))
      .catch(() => {});
    return () => {
      here = false;
    };
  }, [photo, told, date]);
  useEffect(() => () => URL.revokeObjectURL(showing), [showing]);

  const save = async () => {
    if (!file) return;
    const touch = matchMedia("(pointer: coarse)").matches;
    if (touch && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch (error) {
        if ((error as Error).name === "AbortError") return;
      }
    }
    const url = URL.createObjectURL(file);
    // Browsers inside LINE and Instagram ignore downloads, so show the picture to press and hold.
    if (touch) return setShowing(url);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };

  return (
    <>
      <div className="row">
        <button className="go" onClick={save} disabled={!file}>
          เก็บภาพนี้ไว้
        </button>
        {children}
      </div>
      {showing && (
        <div className="sheet" role="dialog" aria-modal="true" aria-label="ภาพฟ้าของคุณ">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={showing} alt={`${told.name} ${told.look} ${told.heal}`} />
          <p>กดค้างที่ภาพเพื่อบันทึกหรือส่งต่อ</p>
          <button className="go" autoFocus onClick={() => setShowing("")}>
            กลับไปที่ฟ้า
          </button>
        </div>
      )}
    </>
  );
}
