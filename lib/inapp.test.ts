import { describe, expect, it } from "vitest";
import { browserName, inApp, wayOut } from "@/lib/inapp";
import { squares } from "@/lib/qr";

const agents = {
  lineIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.9.0",
  lineAndroid: "Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0 Mobile Safari/537.36 Line/14.9.1/IAB",
  instagramIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F90 Instagram 337.0.2.24.99 (iPhone15,3; iOS 17_5; th_TH; th; scale=3.00; 1290x2796; 610674571)",
  instagramAndroid: "Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0 Mobile Safari/537.36 Instagram 337.0.0.35.90 Android",
  facebookAndroid: "Mozilla/5.0 (Linux; Android 14; SM-S918B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/470.0.0.40.74;]",
  messengerIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F90 [FBAN/MessengerForiOS;FBAV/460.0;FBDV/iPhone15,3]",
  tiktokAndroid: "Mozilla/5.0 (Linux; Android 14; SM-S918B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0 Mobile Safari/537.36 musical_ly_2023406030 BytedanceWebview/d8a21c6",
  otherAndroid: "Mozilla/5.0 (Linux; Android 14; SM-S918B Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0 Mobile Safari/537.36",
  otherIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
  safari: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
  chromeAndroid: "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
  chromeIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.6478.153 Mobile/15E148 Safari/604.1",
  samsung: "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36",
  desktop: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
  firefoxIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/127.0 Mobile/15E148 Safari/605.1.15",
  edgeIos: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 EdgiOS/126.0.2592.56 Mobile/15E148 Safari/605.1.15",
  firefoxAndroid: "Mozilla/5.0 (Android 14; Mobile; rv:127.0) Gecko/127.0 Firefox/127.0",
  edgeAndroid: "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36 EdgA/126.0.0.0",
  ipadAsDesktop: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15",
  googlebot: "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"
};

describe("browsers inside other apps", () => {
  it("knows the apps people open links in", () => {
    expect(inApp(agents.lineIos)).toEqual({ app: "LINE", system: "ios" });
    expect(inApp(agents.lineAndroid)).toEqual({ app: "LINE", system: "android" });
    expect(inApp(agents.instagramIos)).toEqual({ app: "Instagram", system: "ios" });
    expect(inApp(agents.instagramAndroid)).toEqual({ app: "Instagram", system: "android" });
    expect(inApp(agents.facebookAndroid)).toEqual({ app: "Facebook", system: "android" });
    expect(inApp(agents.messengerIos)).toEqual({ app: "Messenger", system: "ios" });
    expect(inApp(agents.tiktokAndroid)).toEqual({ app: "TikTok", system: "android" });
  });

  it("sees an unnamed app by what its browser leaves out", () => {
    expect(inApp(agents.otherAndroid)).toEqual({ app: "", system: "android" });
    expect(inApp(agents.otherIos)).toEqual({ app: "", system: "ios" });
  });

  it("leaves real browsers alone", () => {
    for (const name of ["safari", "chromeAndroid", "chromeIos", "samsung", "desktop", "firefoxIos", "edgeIos", "firefoxAndroid", "edgeAndroid", "ipadAsDesktop", "googlebot"] as const)
      expect(inApp(agents[name]), name).toBeNull();
  });

  it("leaves the site installed on a home screen alone, though an iPhone gives it the same name as an in-app browser", () => {
    expect(inApp(agents.otherIos, true)).toBeNull();
    expect(inApp(agents.lineIos, true)).toBeNull();
  });

  it("knows the TikTok that Thai phones have", () => {
    expect(inApp("Mozilla/5.0 (Linux; Android 14; SM-S918B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0 Mobile Safari/537.36 trill_350003 JsSdk/1.0")).toEqual({ app: "TikTok", system: "android" });
  });

  it("gives each a way out to the real browser, keeping the page and what follows the question mark", () => {
    const url = "https://example.test/result/abc?a=12345";
    expect(wayOut(url, { app: "LINE", system: "ios" })).toBe("https://example.test/result/abc?a=12345&openExternalBrowser=1");
    expect(wayOut(url, { app: "Instagram", system: "android" })).toBe(
      "intent://example.test/result/abc?a=12345#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;S.browser_fallback_url=https%3A%2F%2Fexample.test%2Fresult%2Fabc%3Fa%3D12345;end"
    );
    expect(wayOut(url, { app: "Instagram", system: "ios" })).toBe("x-safari-https://example.test/result/abc?a=12345");
    expect(wayOut(url, { app: "", system: "other" })).toBe("");
    // An Android app that is not known to pass an intent on gets no link: there it would be an error page.
    expect(wayOut(url, { app: "", system: "android" })).toBe("");
    expect(wayOut(url, { app: "TikTok", system: "android" })).toBe("");
    expect(browserName({ app: "LINE", system: "ios" })).toBe("Safari");
    expect(browserName({ app: "LINE", system: "android" })).toBe("เบราว์เซอร์");
  });
});

describe("the QR code", () => {
  it("is square, with the three corner marks every scanner looks for", () => {
    const grid = squares("https://example.test/");
    expect(grid.length).toBeGreaterThanOrEqual(21);
    expect(grid.every((row) => row.length === grid.length)).toBe(true);
    const corner = (top: number, left: number) => [0, 6].every((at) => grid[top + at].slice(left, left + 7).every(Boolean)) && grid[top + 3][left + 3] && !grid[top + 1][left + 1];
    expect(corner(0, 0) && corner(0, grid.length - 7) && corner(grid.length - 7, 0)).toBe(true);
  });

  it("gives the same squares for the same address, and other squares for another", () => {
    expect(squares("https://example.test/")).toEqual(squares("https://example.test/"));
    expect(squares("https://example.test/")).not.toEqual(squares("https://example.test/x"));
  });
});
