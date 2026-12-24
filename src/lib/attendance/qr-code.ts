import { createHmac, timingSafeEqual } from "node:crypto";

/** A new code every 10 seconds. The one before it still works, so a slow scan does not fail. */
export const WINDOW_SECONDS = 10;
const WINDOW_MS = WINDOW_SECONDS * 1000;
const PREFIX = "SEMESTA1";
/** 128 bits are far too many to guess within 20 seconds, and keep the code easy to scan. */
const SIGNATURE_BYTES = 16;
const SHAPE = /^SEMESTA1\.([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.([0-9a-z]{1,11})\.([A-Za-z0-9_-]{22})$/;

const windowOf = (now: Date) => Math.floor(now.getTime() / WINDOW_MS);
const sign = (sessionId: string, window: number, secret: string) =>
  createHmac("sha256", secret).update(`attendance:${sessionId}:${window}`).digest().subarray(0, SIGNATURE_BYTES);

/** The text inside the QR code for this moment. Only the server knows the secret. */
export function createAttendanceCode(sessionId: string, now: Date, secret: string): { code: string; endsAt: number } {
  const window = windowOf(now);
  return {
    code: [PREFIX, sessionId, window.toString(36), sign(sessionId, window, secret).toString("base64url")].join("."),
    endsAt: (window + 1) * WINDOW_MS,
  };
}

export type CodeCheck = { ok: true; sessionId: string } | { ok: false; reason: "invalid_code" | "expired_code" };

/** Checks the signature first, so an edited code is never called expired. */
export function verifyAttendanceCode(code: string, now: Date, secret: string): CodeCheck {
  const [, sessionId, windowText, signature] = SHAPE.exec(code) ?? [];
  if (!sessionId || !windowText || !signature) return { ok: false, reason: "invalid_code" };

  const window = parseInt(windowText, 36);
  const expected = sign(sessionId, window, secret);
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected))
    return { ok: false, reason: "invalid_code" };

  const age = windowOf(now) - window;
  return age === 0 || age === 1 ? { ok: true, sessionId } : { ok: false, reason: "expired_code" };
}
