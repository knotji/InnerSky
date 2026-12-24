type Wrote = { gemini: number; spare: number; streak: number; failedAt: number };
const shared = globalThis as { innerskyWrote?: Wrote };

/** Since the server started: answers Gemini wrote, and times we had to say it was busy. Kept on globalThis because each route is bundled apart. */
export const wrote = (shared.innerskyWrote ??= { gemini: 0, spare: 0, streak: 0, failedAt: 0 });
