import { createHmac, timingSafeEqual } from "node:crypto";

/** A new code every 10 seconds. The one before it still works, so a slow scan does not fail. */
export const WINDOW_SECONDS = 10;
const WINDOW_MS = WINDOW_SECONDS * 1000;
/** A code for a class session never works for an event, a wisuda, or a day of the PKKMB, or the other way around. */
const PREFIXES = {
  attendance: "SEMESTA1",
  event: "SEMESTA1E",
  ceremony: "SEMESTA1W",
  orientation: "SEMESTA1P",
} as const;
export type CodeKind = keyof typeof PREFIXES;
const KINDS = Object.keys(PREFIXES) as CodeKind[];
/** 128 bits are far too many to guess within 20 seconds, and keep the code easy to scan. */
const SIGNATURE_BYTES = 16;
const SHAPE =
  /^(SEMESTA1[EWP]?)\.([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.([0-9a-z]{1,11})\.([A-Za-z0-9_-]{22})$/;

const windowOf = (now: Date) => Math.floor(now.getTime() / WINDOW_MS);
const sign = (kind: CodeKind, id: string, window: number, secret: string) =>
  createHmac("sha256", secret).update(`${kind}:${id}:${window}`).digest().subarray(0, SIGNATURE_BYTES);

/** The text inside the QR code for this moment. Only the server knows the secret. */
export function createCode(kind: CodeKind, id: string, now: Date, secret: string): { code: string; endsAt: number } {
  const window = windowOf(now);
  const signature = sign(kind, id, window, secret).toString("base64url");
  return {
    code: [PREFIXES[kind], id, window.toString(36), signature].join("."),
    endsAt: (window + 1) * WINDOW_MS,
  };
}

/** The code of now and the one after it, so a screen changes on time even on a slow connection. */
export function upcomingCodes(kind: CodeKind, id: string, now: Date, secret: string) {
  return [0, WINDOW_SECONDS].map((later) => {
    const { code, endsAt } = createCode(kind, id, new Date(now.getTime() + later * 1000), secret);
    const endsIn = endsAt - now.getTime();
    return { code, startsIn: endsIn - WINDOW_MS, endsIn };
  });
}

export type CodeCheck =
  { ok: true; kind: CodeKind; id: string } | { ok: false; reason: "invalid_code" | "expired_code" };

/** Checks the signature first, so an edited code is never called expired. */
export function verifyCode(code: string, now: Date, secret: string): CodeCheck {
  const [, prefix, id, windowText, signature] = SHAPE.exec(code) ?? [];
  if (!prefix || !id || !windowText || !signature) return { ok: false, reason: "invalid_code" };

  const kind = KINDS.find((value) => PREFIXES[value] === prefix)!;
  const window = parseInt(windowText, 36);
  const expected = sign(kind, id, window, secret);
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected))
    return { ok: false, reason: "invalid_code" };

  const age = windowOf(now) - window;
  return age === 0 || age === 1 ? { ok: true, kind, id } : { ok: false, reason: "expired_code" };
}
