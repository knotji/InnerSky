/**
 * Browsers that live inside other apps. They cannot share a file, most ignore downloads, and some cannot save a
 * picture at all, so the page offers a way out to the phone's real browser before the visitor makes something to keep.
 */
export type InApp = { app: string; system: "ios" | "android" | "other" };

const APPS: [RegExp, string][] = [
  [/\bLine\//i, "LINE"],
  [/Instagram/i, "Instagram"],
  [/Messenger|MessengerForiOS|Orca-Android/i, "Messenger"],
  [/FBAN|FBAV|FB_IAB|FB4A|FBIOS/i, "Facebook"],
  [/TikTok|musical_ly|trill_|Bytedance/i, "TikTok"],
  [/Twitter/i, "X"],
  [/Snapchat/i, "Snapchat"],
  [/KAKAOTALK/i, "KakaoTalk"],
  [/Threads|Barcelona/i, "Threads"]
];

/** `standalone` is true for the site installed on a home screen: on an iPhone that looks just like an in-app browser. */
export function inApp(agent: string, standalone = false): InApp | null {
  if (standalone) return null;
  const system = /Android/i.test(agent) ? "android" : /iPhone|iPad|iPod/i.test(agent) ? "ios" : "other";
  const known = APPS.find(([mark]) => mark.test(agent));
  if (known) return { app: known[1], system };
  // An Android page inside some other app says "wv". An iPhone page inside one has no "Safari" in its name.
  if (system === "android" && /; wv\)/.test(agent)) return { app: "", system };
  if (system === "ios" && /AppleWebKit/i.test(agent) && !/Safari\//i.test(agent)) return { app: "", system };
  return null;
}

const PASSES_INTENTS = ["Facebook", "Instagram", "Messenger", "Threads"];

/**
 * A link that opens `url` in the phone's real browser, or "" when this app gives no way to do it from a page.
 * LINE has its own switch. Meta's Android apps pass an intent on to the phone's own browser. iPhones from iOS 17 on understand
 * x-safari-https; older ones ignore the tap, which is why the page also offers to copy the address.
 */
export function wayOut(url: string, here: InApp): string {
  const address = new URL(url);
  if (here.app === "LINE") {
    address.searchParams.set("openExternalBrowser", "1");
    return address.href;
  }
  // Only Meta's apps are known to pass an intent on. In any other Android app the link would be an error page.
  if (here.system === "android" && !PASSES_INTENTS.includes(here.app)) return "";
  if (here.system === "android")
    return `intent://${address.host}${address.pathname}${address.search}#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;S.browser_fallback_url=${encodeURIComponent(address.href)};end`;
  if (here.system === "ios") return `x-safari-${address.href}`;
  return "";
}

/** The name of the real browser on this phone, for the button. */
export const browserName = (here: InApp) => (here.system === "ios" ? "Safari" : "เบราว์เซอร์");

/** A picture as text, because many in-app browsers can save that from a long press but not a "blob:" address. */
export const asData = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
