"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import Install, { useOffline } from "@/components/Install";
import Leave, { useInApp } from "@/components/Leave";
import { closeDialog, openDialog } from "@/lib/dialog";
import { asData } from "@/lib/inapp";
import { KEPT_FOR, LAST, forget, keep, photoId, read, samePhoto, sameSky, stale, type Kept, type Told } from "@/lib/last";
import { drawCard, forAi, open, type Photo } from "@/lib/photo";
import { landing, placeOf, type Place } from "@/lib/place";
import { spare } from "@/lib/spare";
import { th } from "@/lib/thai";
import { voices } from "@/lib/voices";
import { within } from "@/lib/within";

type Phase = "home" | "looking" | "told" | "voices" | "nosky";
/** `slow` marks words that have just been written: only those arrive phrase by phrase. */
type View = { phase: Phase; photo: Photo | null; told: Told | null; voice: number; day: number; slow?: boolean; saved?: Kept; temporary?: boolean };
/** One line under the buttons: something went wrong (`bad`), or something was done. */
type Word = { text: string; bad?: boolean } | null;

/** Another tab removed or replaced this sky, or its thirty days are over. Said aloud, or the screen would change for no reason. */
const GONE: Word = { text: "ฟ้าผืนนี้ไม่ได้อยู่ในเครื่องแล้ว" };
const START: View = { phase: "home", photo: null, told: null, voice: 0, day: 0 };
const LEAST_WAIT = 2400;
// The server gives up after 20 seconds. A little longer here covers a slow connection.
const MOST_WAIT = 25_000;
const WHY = {
  busy: "ตอนนี้ยังดูฟ้าผืนนี้ให้ไม่ได้ เลยหยิบประโยคที่เราเขียนไว้มาให้ก่อน",
  often: "ขอพักดูฟ้าสักครู่นะ ระหว่างนี้หยิบประโยคที่เราเขียนไว้มาให้ก่อน",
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
  const [hasLast, setHasLast] = useState(false);
  const [word, setWord] = useState<Word>(null);
  const [over, setOver] = useState(false);
  const [review, setReview] = useState(false);
  const now = useRef(view);
  const was = useRef(view);
  const arriving = useRef<Word>(null);
  const leaving = useRef(false);
  const asking = useRef<AbortController | null>(null);
  const main = useRef<HTMLElement>(null);
  const notice = useRef<HTMLParagraphElement>(null);
  const acknowledged = useRef<HTMLInputElement>(null);
  const { phase, photo, told, voice, day, slow } = view;
  useOffline();

  useEffect(() => {
    now.current = view;
  }, [view]);
  useEffect(() => tell("open"), []);

  // Even when the latest words could not be stored, the original photo can still expire or be deleted.
  const show = useCallback((kept: Kept, slow = false, saved: Kept | null = kept) => {
    setView({ ...kept, phase: "told", slow, saved: saved ?? undefined, temporary: !!saved && saved !== kept });
  }, []);

  // Runs when the page opens and on every step back or forward, so Back leads home and a refresh keeps the words.
  const follow = useCallback((step?: PopStateEvent) => {
    if (step) leaving.current = false;
    const place = placeOf(history.state);
    // Still on the same sky: only the saved picture on top of it was closed.
    if (location.hash === "#sky" && now.current.phase !== "home" && !place?.sheet && (!now.current.saved || read())) return;
    asking.current?.abort();
    const kept = read();
    const to = landing(location.hash, !!kept, place);
    if (location.hash === "#sky" && !kept && place?.sky !== "pending") arriving.current ??= GONE;
    if (to === "back") {
      // Asked once only: while developing, React opens the page twice.
      if (!leaving.current) history.back();
      leaving.current = true;
      return;
    }
    if (to === "tidy") history.replaceState(null, "", homeUrl());
    setHasLast(!!kept);
    setWord(arriving.current);
    arriving.current = null;
    if (to === "sky" && kept) show(kept);
    else setView(START);
  }, [show]);

  useEffect(() => {
    follow();
    addEventListener("popstate", follow);
    return () => {
      removeEventListener("popstate", follow);
      asking.current?.abort();
    };
  }, [follow]);

  useEffect(() => {
    setReview(false);
    scrollTo(0, 0);
    main.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  }, [phase]);

  /** Goes back to our own home when that is the step before this one. Otherwise this step becomes home. */
  const home = useCallback(
    (say: Word = null) => {
      arriving.current = say;
      const place = placeOf(history.state);
      if (place?.sheet) return history.go(place.back ? -2 : -1);
      if (place?.back) return history.back();
      history.replaceState(null, "", homeUrl());
      follow();
    },
    [follow]
  );

  // Hide both the reading and any picture on top of it immediately, before the history traversal.
  const discard = useCallback((say: Word) => {
    asking.current?.abort();
    was.current = START;
    now.current = START;
    setView(START);
    home(say);
  }, [home]);

  // A newer voice wins over an in-flight request, but its photo is still here to view or remove.
  const changed = useCallback((saved: Kept, latest = read()) => {
    if (sameSky(latest, saved)) return false;
    if (latest && samePhoto(latest, saved)) {
      asking.current?.abort();
      mark("told");
      show(latest);
      setWord({ text: "ฟ้าผืนนี้มีประโยคใหม่แล้ว เลยเปิดประโยคล่าสุดให้นะ" });
    } else discard(GONE);
    return true;
  }, [discard, show]);

  // A tab may have been asleep while a different tab replaced or removed the photo.
  // Only the availability of the last sky is remembered on the home screen.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const sync = () => {
      clearTimeout(timer);
      const latest = read();
      setHasLast(!!latest);
      const { saved, phase } = now.current;
      if (saved && (!latest || stale(saved.day))) return discard(GONE);
      if (saved && phase === "looking" && changed(saved, latest)) return;
      // Thirty days exceeds the browser timer limit. Recheck at most a day at a time.
      const sky = saved ?? latest;
      if (sky) timer = setTimeout(sync, Math.min(86_400_000, Math.max(1, sky.day + KEPT_FOR - Date.now())));
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === LAST || event.key === null) sync();
    };
    const resume = () => {
      if (document.visibilityState === "visible") sync();
    };
    sync();
    addEventListener("storage", onStorage);
    addEventListener("pageshow", sync);
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearTimeout(timer);
      removeEventListener("storage", onStorage);
      removeEventListener("pageshow", sync);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [changed, discard, view.saved]);

  const openLast = () => {
    const latest = read();
    setHasLast(!!latest);
    if (!latest) return setWord({ text: "ไม่พบฟ้าผืนล่าสุดในเครื่องแล้ว" });
    setWord(null);
    mark("told");
    show(latest);
  };

  /** Every new try stops the one before it, so the photo picked last is the one that gets read. */
  const begin = useCallback(() => {
    asking.current?.abort();
    // Words that were already read come back at once, not phrase by phrase again.
    if (now.current.phase !== "looking") was.current = { ...now.current, slow: false };
    setWord(null);
    return (asking.current = new AbortController());
  }, []);

  /** Puts the visitor back where they were before the sky started looking. */
  const restore = useCallback(
    (say: Word = null) => {
      asking.current?.abort();
      if (was.current.phase === "home" || (was.current.saved && !sameSky(read(), was.current.saved))) return home(say);
      mark(was.current.saved ? "told" : "pending");
      setWord(say);
      setView(was.current);
    },
    [home]
  );

  const ask = useCallback(
    async (from: Photo, how: number, source?: Kept, stop = begin()) => {
      if (source && changed(source)) return;
      setView({ phase: "looking", photo: from, told: null, voice: how, day: 0, saved: source });
      const settle = new Promise((resolve) => setTimeout(resolve, LEAST_WAIT));
      const wait = within(MOST_WAIT, stop.signal);
      let answer: Told | null;
      const instead = (why: Told["why"]) => {
        const lines = spare[from.tint.kind];
        return { ...lines[Math.floor(Math.random() * lines.length)], why };
      };
      try {
        const image = await forAi(from);
        if (stop.signal.aborted) return;
        // Conversion may outlive the source. Never send an expired or removed photo again.
        if (source && changed(source)) return;
        const response = await fetch(`/api/read?voice=${how}`, {
          method: "POST",
          headers: { "Content-Type": "image/jpeg" },
          body: image,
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
      if (source && changed(source)) return;
      if (!answer) {
        const previous = was.current;
        if (previous.told && previous.photo === from) {
          mark(previous.saved ? "told" : "pending");
          setWord({ text: "ครั้งนี้มองไม่เห็นฟ้าในรูป เลยเก็บประโยคเดิมไว้ให้นะ" });
          return setView({ ...previous, phase: "told" });
        }
        mark("pending");
        return setView((seen) => ({ ...seen, phase: "nosky" }));
      }
      const id = crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join("-");
      const kept = { id, photoId: source && photoId(source), photo: from, told: answer, voice: how, day: source?.day ?? Date.now() };
      const stored = await keep(kept, stop.signal, source);
      if (stop.signal.aborted) return;
      if (!stored && source && changed(source)) return;
      const saved = stored ? kept : source ?? null;
      mark(saved ? "told" : "pending");
      show(kept, true, saved);
    },
    [begin, changed, show]
  );

  // The looking screen comes first, on the home sky, because a large photo can take a while to open.
  const toss = useCallback(
    async (src: string) => {
      const stop = begin();
      mark("pending");
      setView({ ...START, phase: "looking" });
      try {
        const next = await open(src);
        if (!stop.signal.aborted) await ask(next, 0, undefined, stop);
      } catch {
        if (!stop.signal.aborted) restore({ text: "รูปนี้เปิดไม่ได้ ลองเลือกอีกใบนะ แบบ jpg หรือ png", bad: true });
      }
    },
    [ask, begin, restore]
  );

  // Pinch zoom can show only a small part of the layout. If the whole notice cannot fit,
  // let the visitor pan and read it, then explicitly acknowledge it for one choice.
  const canChoose = useCallback(() => {
    const note = notice.current;
    if (!note) return false;
    const box = note.getBoundingClientRect();
    const { offsetLeft: left, offsetTop: top, width, height, scale } =
      window.visualViewport ?? { offsetLeft: 0, offsetTop: 0, width: innerWidth, height: innerHeight, scale: 1 };
    const visible = box.width > 0 && box.height > 0 && box.left >= left && box.top >= top && box.right <= left + width && box.bottom <= top + height;
    if (visible || acknowledged.current?.checked) {
      if (acknowledged.current) acknowledged.current.checked = false;
      setReview(false);
      setWord(null);
      return true;
    }
    note.focus({ preventScroll: true });
    note.scrollIntoView({ block: "center" });
    const zoomed = scale > 1 || box.width > width || box.height > height;
    setReview(zoomed);
    setWord({ text: zoomed ? "อ่านเรื่องรูปด้านบน แล้วติ๊กก่อนเลือกรูปหรือวางอีกครั้งนะ" : "อ่านเรื่องรูปด้านบน แล้วเลือกรูปหรือวางอีกครั้งนะ" });
    return false;
  }, []);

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
      setOver(event.type === "dragover" && !!notice.current);
      if (event.type === "drop" && canChoose()) void take(event.dataTransfer.files[0]);
    };
    const names = ["dragover", "dragleave", "drop"] as const;
    names.forEach((name) => addEventListener(name, drag));
    return () => names.forEach((name) => removeEventListener(name, drag));
  }, [take, canChoose]);

  const privacy = (
    <>
      <p className="tiny privacy" ref={notice} id="privacy" tabIndex={-1}>
        Gemini ของ Google จะดูรูปนี้ และ Google อาจเก็บไว้พัฒนาบริการ เลือกรูปที่มีแต่ฟ้านะ <Link href="/about">อ่านเพิ่ม</Link>
      </p>
      {review && (
        <label className="quiet review">
          <input type="checkbox" ref={acknowledged} aria-describedby="privacy" />
          อ่านเรื่องการใช้รูปแล้ว
        </label>
      )}
    </>
  );
  const pick = (label: string, className: string, camera = false) => (
    <label className={className}>
      {label}
      <input
        type="file"
        accept="image/*"
        aria-describedby="privacy"
        capture={camera ? "environment" : undefined}
        onClick={(event) => {
          if (!canChoose()) event.preventDefault();
        }}
        // The disclosure was on screen at the click. Not asked again here: a phone turned while taking the photo would lose it.
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          void take(file);
        }}
      />
    </label>
  );
  const remove = async () => {
    if (!view.saved) return;
    const result = await forget(view.saved);
    if (now.current !== view) return;
    if (result === "failed") return setWord({ text: "ลบรูปจากเครื่องไม่สำเร็จ ลองอีกครั้งนะ", bad: true });
    discard(result === "removed" ? { text: "ลบออกจากเครื่องแล้ว" } : GONE);
  };
  const stillHere = () => {
    if (now.current !== view) return false;
    return !view.saved || !changed(view.saved);
  };
  const said = word && (
    <p className="note" role={word.bad ? "alert" : undefined}>
      {word.text}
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
    <div className={phase === "home" || phase === "nosky" ? "stage choosing" : "stage"} style={wear as CSSProperties}>
      {sky ? (
        <div className="photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={sky.src} className={phase === "looking" ? "toss" : undefined} src={sky.src} alt="ฟ้าของคุณ" />
        </div>
      ) : (
        <div className="photo sky" />
      )}
      {/* Mounted once and never removed, so a screen reader hears "done" lines whichever screen they land on. */}
      <p className="hush" role="status">
        {word && !word.bad ? word.text : ""}
      </p>
      <main ref={main} style={pace}>
        {phase === "home" && (
          <>
            <h1 tabIndex={-1}>{over ? "ปล่อยลงมาได้เลย" : "วันนี้ฟ้าเป็นยังไงบ้าง"}</h1>
            <p className="lead">
              <Phrases>โยนรูปฟ้ามา แล้วรับประโยคฮีลใจจากฟ้าผืนนั้น</Phrases>
            </p>
            {privacy}
            <div className="row">
              {pick("ถ่ายฟ้าตอนนี้", "go phone", true)}
              {pick("เลือกรูปฟ้า", "quiet phone")}
              {pick("เลือกรูปฟ้า", "go desk")}
            </div>
            <div className="row">
              {hasLast ? (
                <button className="quiet" onClick={openLast}>
                  ดูฟ้าผืนล่าสุด
                </button>
              ) : (
                <button className="quiet" onClick={() => void toss(`/skies/${document.documentElement.dataset.hour ?? "dusk"}.jpg`)}>
                  ลองฟ้าผืนนี้ก่อน
                </button>
              )}
            </div>
            {said}
            <Leave />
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
            {told.why && (
              <p className={`note${late}`}>
                <Phrases>{WHY[told.why]}</Phrases>
              </p>
            )}
            <Keep key={view.temporary ? "temporary" : told.heal} photo={photo} told={told} date={dateOf(day)} late={late} stillHere={stillHere}>
              {told.why ? (
                <button className="quiet" onClick={() => void ask(photo, voice, view.saved)}>
                  ลองดูฟ้าอีกครั้ง
                </button>
              ) : (
                <button className="quiet" onClick={() => (setWord(null), setView({ ...view, phase: "voices" }))}>
                  ฟังอีกแบบ
                </button>
              )}
              {view.temporary && (
                <button className="quiet" onClick={() => view.saved && stillHere() && show(view.saved)}>
                  กลับไปประโยคเดิม
                </button>
              )}
              <button className="quiet" onClick={() => home()}>
                โยนฟ้าผืนใหม่
              </button>
            </Keep>
            {said}
            {view.temporary && !told.why && (
              <p className="note" role="status">
                เครื่องนี้ยังจำประโยคเดิมอยู่ ถ้าชอบประโยคใหม่ เก็บภาพนี้ไว้ก่อนออกนะ
              </p>
            )}
            <div className={`after${late}`}>
              <h2>ลองทำ ถ้าพอมีแรง</h2>
              <p className="step">
                <Phrases>{told.step}</Phrases>
              </p>
              <Install />
              <p className="tiny">{told.why ? "ประโยคนี้เราเขียนเอง เลือกตามสีของฟ้า" : "Gemini ของ Google เขียนประโยคนี้จากฟ้าในรูป"}</p>
              {view.saved ? (
                <button className="quiet note" onClick={() => void remove()}>
                  ลบฟ้าผืนนี้ออกจากเครื่อง
                </button>
              ) : (
                <p className="note">เครื่องนี้จำฟ้าผืนนี้ไม่ได้ ถ้าอยากเก็บไว้ กด “เก็บภาพนี้ไว้” ก่อนออกนะ</p>
              )}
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
                <button key={name} onClick={() => void ask(photo, index, view.saved)}>
                  {th(name)}
                </button>
              ))}
            </div>
            <button className="quiet" onClick={() => (setWord(null), setView({ ...view, phase: "told", slow: false }))}>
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
            {privacy}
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

function Keep({ photo, told, date, late, stillHere, children }: { photo: Photo; told: Told; date: string; late: string; stillHere: () => boolean; children: React.ReactNode }) {
  const [file, setFile] = useState<File | null>(null);
  const [failed, setFailed] = useState(false);
  const [showing, setShowing] = useState<{ id: number; src: string } | null>(null);
  const opening = useRef(0);
  const closing = useRef<Promise<void> | null>(null);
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
      opening.current++;
    };
  }, [draw]);

  const save = async (file: File, id = ++opening.current) => {
    if (!stillHere()) return;
    const touch = matchMedia("(pointer: coarse)").matches;
    if (touch && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch (error) {
        if ((error as Error).name === "AbortError") return;
      }
    }
    // Browsers inside LINE and Instagram ignore downloads, so show the picture to press and hold.
    if (touch) {
      // Prepare the picture before adding a history step. Its previous close may still be going back.
      const src = await asData(file);
      if (closing.current) await closing.current;
      if (opening.current !== id || !stillHere()) return;
      // Its own step in the history, so the phone's Back closes the picture and stays on this sky.
      const place = placeOf(history.state);
      if (!place?.sheet) history.pushState({ innersky: { ...(place ?? { sky: "told", back: false }), sheet: true } }, "");
      return setShowing({ id, src });
    }
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  const finish = useCallback((id: number, fromBack: boolean) => {
    // Native close can arrive a frame after Back, even after the picture has already reopened.
    if (opening.current !== id) return;
    opening.current++;
    if (!fromBack && placeOf(history.state)?.sheet) {
      closing.current = new Promise<void>((resolve) => {
        addEventListener("popstate", () => {
          closing.current = null;
          resolve();
        }, { once: true });
      });
      history.back();
    }
    setShowing(null);
    opener.current?.focus({ preventScroll: true });
  }, []);
  // After a failed drawing the button draws again, then saves.
  const again = async () => {
    const id = ++opening.current;
    setFailed(false);
    try {
      const made = await draw();
      if (opening.current !== id) return;
      setFile(made);
      await save(made, id);
    } catch {
      if (opening.current === id) setFailed(true);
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
      {showing && <Sheet key={showing.id} {...showing} alt={`${told.name} ${told.look} ${told.heal}`} finish={finish} />}
    </>
  );
}

/** The saved picture, to press and hold. A real dialog: Escape and Back close it. The caller hands the focus back, since Safari does not focus a tapped button. */
function Sheet({ id, src, alt, finish }: { id: number; src: string; alt: string; finish: (id: number, fromBack: boolean) => void }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const inside = useInApp();
  useEffect(() => {
    const dialog = sheet.current!;
    openDialog(dialog);
    const shut = () => {
      // Finish this opening now. Its queued close event cannot dismiss a new one.
      closeDialog(dialog);
      finish(id, true);
    };
    addEventListener("popstate", shut);
    return () => removeEventListener("popstate", shut);
  }, [finish, id]);
  return (
    <dialog ref={sheet} className="sheet" aria-label="ภาพฟ้าของคุณ" onClose={() => finish(id, false)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} width={1080} height={1920} alt={alt} />
      <p>{inside ? "กดค้างที่ภาพเพื่อบันทึก ถ้าเก็บไม่ได้ แคปหน้าจอนี้ไว้แทนได้นะ" : "กดค้างที่ภาพเพื่อบันทึกหรือส่งต่อ"}</p>
      <button className="go" autoFocus onClick={() => sheet.current && closeDialog(sheet.current)}>
        กลับไปที่ฟ้า
      </button>
    </dialog>
  );
}
