"use client";

import { useEffect, useSyncExternalStore } from "react";

type InstallPrompt = Event & { prompt: () => Promise<unknown> };

let offer: InstallPrompt | null = null;
const watchers = new Set<() => void>();
const tell = (next: InstallPrompt | null) => {
  offer = next;
  watchers.forEach((watcher) => watcher());
};
const watch = (watcher: () => void) => {
  watchers.add(watcher);
  return () => watchers.delete(watcher);
};

// The browser may offer before the visitor reaches the place where we ask, so hold on to it from the start.
if (typeof window !== "undefined") {
  addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    tell(event as InstallPrompt);
  });
  addEventListener("appinstalled", () => tell(null));
}

const way = () => {
  if (matchMedia("(display-mode: standalone)").matches) return "none";
  if (offer) return "ask";
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  // Browsers inside LINE, Instagram and Facebook cannot add to the home screen.
  return apple && !/Line\/|Instagram|FBAN|FBAV/.test(navigator.userAgent) ? "apple" : "none";
};

export function useOffline() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production") void navigator.serviceWorker?.register("/sw.js").catch(() => {});
  }, []);
}

export default function Install() {
  const how = useSyncExternalStore(watch, way, () => "none");
  if (how === "none") return null;
  return (
    <>
      <h2>ฟ้าแบบไหนก็โยนมาได้อีกนะ</h2>
      <p>วางฟ้าข้างในไว้บนหน้าจอหลัก จะได้เปิดทันก่อนแสงหมด</p>
      {how === "ask" ? (
        <button
          className="quiet lit"
          onClick={() => {
            void offer?.prompt();
            tell(null);
          }}
        >
          วางไว้บนหน้าจอ
        </button>
      ) : (
        <p>แตะปุ่มแชร์ในเบราว์เซอร์ แล้วเลือก “เพิ่มไปยังหน้าจอโฮม”</p>
      )}
    </>
  );
}
