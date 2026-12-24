"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Install, { useOffline } from "@/components/Install";
import Leave, { useInApp } from "@/components/Leave";
import { asData } from "@/lib/inapp";
import { forget, keep, read, type Kept, type Told } from "@/lib/last";
import { drawCard, forAi, open, type Photo } from "@/lib/photo";
import { landing, placeOf, type Place } from "@/lib/place";
import { spare } from "@/lib/spare";
import { th } from "@/lib/thai";
import { voices } from "@/lib/voices";
import { within } from "@/lib/within";

type Phase = "home" | "looking" | "told" | "voices" | "nosky";
/** `slow` marks words that have just been written: only those arrive phrase by phrase. */
type View = { phase: Phase; photo: Photo | null; told: Told | null; voice: number; day: number; slow?: boolean };
/** One line under the buttons: something went wrong (`bad`), or something was done. */
type Word = { text: string; bad?: boolean } | null;

const START: View = { phase: "home", photo: null, told: null, voice: 0, day: 0 };
const LEAST_WAIT = 2400;
// The server gives up after 20 seconds. A little longer here covers a slow connection.
const MOST_WAIT = 25_000;
const WHY = {
  busy: "ตอนนี้ยังดูฟ้าผืนนี้ให้ไม่ได้ เลยหยิบประโยคที่เราเขียนไว้มาให้ก่อน",
  often: "ตอนนี้มีคนโยนฟ้ามาเยอะ ขอพักสักครู่นะ ระหว่างนี้หยิบประโยคที่เราเขียนไว้มาให้ก่อน",
  offline: "ตอนนี้ไม่มีเน็ต เลยหยิบประโยคที่เราเขียนไว้มาให้ก่อน"
};

const dateOf = (day: number) => new Intl.DateTimeFormat("th-TH", { day: "numeric", month: "long", year: "numeric" }).format(day);
const homeUrl = () => location.pathname + location.search;

/** The address holds #sky while a sky is open, in one step of the browser's history at most: a second sky reuses the step. */
const mark = (sky: Place["sky"]) => {
  const here = location.hash === "#sky";
  const back = here ? !!placeOf(history.state)?.back : true;
  history[here ? "replaceState" : "pushState"]({ innersky: { sky, back } }, "", "#sky");
};

const parts = (text: string) => th(text).split(" ");
const turn = (n: number) => ({ "--n": n }) as CSSProperties;
/** Breaks lines only between phrases, never inside one. With `from`, each phrase arrives in its turn. */
const Phrases = ({ children, from }: { children: string; from?: number }) =>
  parts(children).map((phrase, index) => (
    <span key={index}>
      <span className="phrase" style={from === undefined ? undefined : turn(from + index)}>
        {phrase}
      </span>{" "}
    </span>
  ));

/** Tells the server that something happened, as a number only. `once` keeps it to one per browser tab. */
const tell = (what: string, once = true) => {
  try {
    if (once && sessionStorage.getItem(`told.${what}`)) return;
    if (once) sessionStorage.setItem(`told.${what}`, "1");
  } catch {
    return;
  }
  void fetch(`/api/count?what=${what}`, { method: "POST", keepalive: true }).catch(() => {});
};

export default function Sky() {
  const [view, setView] = useState(START);
  const [last, setLast] = useState<Kept | null>(null);
  const [word, setWord] = useState<Word>(null);
  const [over, setOver] = useState(false);
  const now = useRef(view);
  const was = useRef(view);
  const arriving = useRef<Word>(null);
  const leaving = useRef(false);
  const asking = useRef<AbortController | null>(null);
  const main = useRef<HTMLElement>(null);
  const { phase, photo, told, voice, day, slow } = view;
  useOffline();

  useEffect(() => {
    now.current = view;
  }, [view]);
  useEffect(() => tell("open"), []);

  const show = useCallback((kept: Kept, slow = false) => setView({ phase: "told", ...kept, slow }), []);

  // Runs when the page opens and on every step back or forward, so Back leads home and a refresh keeps the words.
  const follow = useCallback((step?: PopStateEvent) => {
    if (step) leaving.current = false;
    const place = placeOf(history.state);
    // Still on the same sky: only the saved picture on top of it was closed.
    if (location.hash === "#sky" && now.current.phase !== "home" && !place?.sheet) return;
    asking.current?.abort();
    const kept = read();
    const to = landing(location.hash, !!kept, place);
    if (to === "back") {
      // Asked once only: while developing, React opens the page twice.
      if (!leaving.current) history.back();
      leaving.current = true;
      return;
    }
    if (to === "tidy") history.replaceState(null, "", homeUrl());
    setLast(kept);
    setWord(arriving.current);
    arriving.current = null;
    if (to === "sky" && kept) show(kept);
    else setView((seen) => ({ ...seen, phase: "home" }));
  }, [show]);

  useEffect(() => {
    follow();
    addEventListener("popstate", follow);
    return () => removeEventListener("popstate", follow);
  }, [follow]);

  useEffect(() => {
    scrollTo(0, 0);
    main.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  }, [phase]);

  /** Goes back to our own home when that is the step before this one. Otherwise this step becomes home. */
  const home = useCallback(
    (say: Word = null) => {
      arriving.current = say;
      if (placeOf(history.state)?.back) return history.back();
      history.replaceState(null, "", homeUrl());
      follow();
    },
    [follow]
  );

  /** Every new try stops the one before it, so the photo picked last is the one that gets read. */
  const begin = useCallback(() => {
    asking.current?.abort();
    if (now.current.phase !== "looking") was.current = now.current;
    setWord(null);
    return (asking.current = new AbortController());
  }, []);

  /** Puts the visitor back where they were before the sky started looking. */
  const restore = useCallback(
    (say: Word = null) => {
      asking.current?.abort();
      if (was.current.phase === "home") return home(say);
      mark(was.current.phase === "nosky" ? "pending" : "told");
      setWord(say);
      setView(was.current);
    },
    [home]
  );

  const ask = useCallback(
    async (from: Photo, how: number, stop = begin()) => {
      setView({ phase: "looking", photo: from, told: null, voice: how, day: 0 });
      const settle = new Promise((resolve) => setTimeout(resolve, LEAST_WAIT));
      const wait = within(MOST_WAIT, stop.signal);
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
          signal: wait.signal
        });
        const body = await response.json();
        answer = response.ok ? (body.isSky === false ? null : body) : instead(response.status === 429 ? "often" : "busy");
      } catch {
        answer = instead(navigator.onLine ? "busy" : "offline");
      } finally {
        wait.done();
      }
      await settle;
      if (stop.signal.aborted) return;
      mark(answer ? "told" : "pending");
      if (!answer) return setView((seen) => ({ ...seen, phase: "nosky" }));
      const kept = { photo: from, told: answer, voice: how, day: Date.now() };
      keep(kept);
      show(kept, true);
    },
    [begin, show]
  );

  // The looking screen comes first, on the home sky, because a large photo can take a while to open.
  const toss = useCallback(
    async (src: string) => {
      const stop = begin();
      mark("pending");
      setView({ ...START, phase: "looking" });
      try {
        const next = await open(src);
        if (!stop.signal.aborted) await ask(next, 0, stop);
      } catch {
        if (!stop.signal.aborted) restore({ text: "รูปนี้เปิดไม่ได้ ลองเลือกอีกใบนะ แบบ jpg หรือ png", bad: true });
      }
    },
    [ask, begin, restore]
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
  const remove = () => {
    forget();
    home({ text: "ลบออกจากเครื่องแล้ว" });
  };
  // Always on the page, so a screen reader hears the words when they come.
  const said = (
    <p className={word ? "note" : "note none"} role={word?.bad ? "alert" : "status"}>
      {word?.text}
    </p>
  );

  // Until a photo is open, the page wears the home sky, which the stylesheet picks by the hour.
  const sky = phase === "home" ? null : photo;
  const wear = sky ? { "--page": sky.tint.page, "--ink": sky.tint.ink, "--shape": sky.width / sky.height } : { "--shape": 0.72 };
  // The words arrive phrase by phrase: the name, how the sky looks, then the sentence. All of it within about three seconds.
  const healAt = told ? 2 + parts(told.look).length : 0;
  const turns = told ? healAt + parts(told.heal).length : 0;
  // Opened again, from "the latest sky" or a refresh, they are simply there.
  const at = (n: number) => (slow ? turn(n) : undefined);
  const late = slow ? " late" : "";
  const pace = phase === "told" && told && slow ? ({ "--end": turns, "--step": `${Math.min(0.42, 3 / turns).toFixed(3)}s` } as CSSProperties) : undefined;

  return (
    <div className="stage" style={wear as CSSProperties}>
      {sky ? (
        <div className="photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={sky.src} className={phase === "looking" ? "toss" : undefined} src={sky.src} alt="ฟ้าของคุณ" />
        </div>
      ) : (
        <div className="photo sky" />
      )}
      <main ref={main} style={pace}>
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
                <button className="quiet" onClick={() => (setWord(null), mark("told"), show(last))}>
                  ดูฟ้าผืนล่าสุด
                </button>
              ) : (
                <button className="quiet" onClick={() => void toss(`/skies/${document.documentElement.dataset.hour ?? "dusk"}.jpg`)}>
                  ยังไม่มีรูป ลองฟ้าผืนนี้ก่อน
                </button>
              )}
            </div>
            {said}
            <p className="note">
              <Phrases>เราไม่เก็บรูปของคุณไว้ที่เรา รูปล่าสุดจะอยู่ในเครื่องนี้เท่านั้น และลบได้เสมอ ส่วน Gemini ของ Google จะช่วยดูรูป ซึ่ง Google อาจเก็บไว้พัฒนาบริการ เลือกรูปที่มีแต่ฟ้า ไม่ติดหน้าใครนะ</Phrases>
            </p>
            {/* After the line about Gemini and Google, which has to be seen before a photo is chosen. */}
            <Leave />
            <p className="tiny">
              <Link href="/about">ฟ้าข้างในคืออะไร</Link>
            </p>
          </>
        )}

        {phase === "looking" && <Looking onStop={() => restore()} />}

        {phase === "told" && told && photo && (
          <>
            <h1 tabIndex={-1} className="told">
              <span className="name phrase" style={at(0)}>
                {th(told.name)}
              </span>
              <span className="look">
                <Phrases from={slow ? 1 : undefined}>{told.look}</Phrases>
              </span>
              <span className={told.heal.length > 64 ? "heal long" : "heal"}>
                <Phrases from={slow ? healAt : undefined}>{told.heal}</Phrases>
              </span>
            </h1>
            {told.why && <p className={`note${late}`}>
                <Phrases>{WHY[told.why]}</Phrases>
              </p>}
            <Keep key={told.heal} photo={photo} told={told} date={dateOf(day)} late={late}>
              {told.why ? (
                <button className="quiet" onClick={() => void ask(photo, voice)}>
                  ลองดูฟ้าอีกครั้ง
                </button>
              ) : (
                <button className="quiet" onClick={() => (setWord(null), setView({ ...view, phase: "voices" }))}>
                  ฟังอีกแบบ
                </button>
              )}
              <button className="quiet" onClick={() => home()}>
                โยนฟ้าผืนใหม่
              </button>
            </Keep>
            {said}
            <div className={`after${late}`}>
              <h2>สิ่งเล็ก ๆ สำหรับวันนี้ ถ้าพอมีแรง</h2>
              <p className="step">
                <Phrases>{told.step}</Phrases>
              </p>
              <Install />
              <p className="note">
                <Phrases>{`${told.why ? "ประโยคข้างบนเราเขียนเอง เลือกให้ตามสีของฟ้า" : "ประโยคข้างบน Gemini เขียนจากฟ้าในรูป"} ตั้งใจให้เป็นเพื่อน ไม่ได้ตัดสินว่าคุณเป็นยังไง`}</Phrases>
              </p>
              <button className="quiet note" onClick={remove}>
                ลบฟ้าผืนนี้ออกจากเครื่อง
              </button>
              <p className="tiny">
                <Phrases>ถ้าใจหนักจนอยากมีคนฟัง</Phrases>
                <span className="phrase">
                  สายด่วนสุขภาพจิต <a href="tel:1323">1323</a>
                </span>{" "}
                <Phrases>ฟรี ทั้งวันทั้งคืน</Phrases>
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
            <button className="quiet" onClick={() => (setWord(null), setView({ ...view, phase: "told" }))}>
              กลับไปประโยคเดิม
            </button>
            {said}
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
            {said}
          </>
        )}
      </main>
    </div>
  );
}

function Looking({ onStop }: { onStop: () => void }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 5000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <>
      <h1 tabIndex={-1} className="small">
        <span key={String(slow)} className="soft" role="status">
          {slow ? "ขอดูอีกนิดนะ ระหว่างนี้หายใจช้า ๆ ไปด้วยกัน" : "กำลังมองฟ้าของคุณอยู่"}
        </span>
      </h1>
      <button className="quiet" onClick={onStop}>
        ยกเลิก
      </button>
    </>
  );
}

function Keep({ photo, told, date, late, children }: { photo: Photo; told: Told; date: string; late: string; children: React.ReactNode }) {
  const [file, setFile] = useState<File | null>(null);
  const [failed, setFailed] = useState(false);
  const [showing, setShowing] = useState("");
  const opener = useRef<HTMLButtonElement>(null);

  const draw = useCallback(async () => new File([await drawCard(photo, told, date)], "fah-khang-nai.jpg", { type: "image/jpeg" }), [photo, told, date]);

  // Ready before the tap: phones only open the share sheet straight after one.
  useEffect(() => {
    let here = true;
    draw()
      .then((made) => here && setFile(made))
      .catch(() => here && setFailed(true));
    return () => {
      here = false;
    };
  }, [draw]);

  const save = async (file: File) => {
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
    if (touch) {
      // Its own step in the history, so the phone's Back closes the picture and stays on this sky.
      history.pushState({ innersky: { ...(placeOf(history.state) ?? { sky: "told", back: false }), sheet: true } }, "");
      // As text rather than a "blob:" address: browsers inside other apps can save that from a long press more often.
      URL.revokeObjectURL(url);
      return setShowing(await asData(file));
    }
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  // After a failed drawing the button draws again, then saves.
  const again = async () => {
    setFailed(false);
    try {
      const made = await draw();
      setFile(made);
      await save(made);
    } catch {
      setFailed(true);
    }
  };

  return (
    <>
      <div className={`row${late}`}>
        <button ref={opener} className="go" onClick={() => void (file ? save(file) : again())} disabled={!file && !failed}>
          เก็บภาพนี้ไว้
        </button>
        {children}
      </div>
      {failed && (
        <p className="note" role="alert">
          ทำภาพไม่สำเร็จ ลองอีกครั้งนะ
        </p>
      )}
      {showing && <Sheet src={showing} alt={`${told.name} ${told.look} ${told.heal}`} onClose={() => (setShowing(""), opener.current?.focus())} />}
    </>
  );
}

/** The saved picture, to press and hold. A real dialog: Escape and Back close it. The caller hands the focus back, since Safari does not focus a tapped button. */
function Sheet({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const inside = useInApp();
  useEffect(() => {
    const dialog = sheet.current!;
    if (!dialog.open) dialog.showModal();
    const shut = () => dialog.close();
    addEventListener("popstate", shut);
    return () => removeEventListener("popstate", shut);
  }, []);
  const closed = () => {
    if (placeOf(history.state)?.sheet) history.back();
    onClose();
  };
  return (
    <dialog ref={sheet} className="sheet" aria-label="ภาพฟ้าของคุณ" onClose={closed}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} width={1080} height={1920} alt={alt} />
      <p>{inside ? "กดค้างที่ภาพเพื่อบันทึก ถ้าเก็บไม่ได้ แคปหน้าจอนี้ไว้แทนได้นะ" : "กดค้างที่ภาพเพื่อบันทึกหรือส่งต่อ"}</p>
      <button className="go" autoFocus onClick={() => sheet.current?.close()}>
        กลับไปที่ฟ้า
      </button>
    </dialog>
  );
}
