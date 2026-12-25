import { createHmac, timingSafeEqual } from "node:crypto";

/** The code on the screen changes every minute, and each one works for a few more. */
export const CARD_WINDOW_SECONDS = 60;
export const CARD_VALID_WINDOWS = 5;
const WINDOW_MS = CARD_WINDOW_SECONDS * 1000;
const SIGNATURE_BYTES = 16;
const SHAPE = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.([0-9a-z]{1,11})\.([A-Za-z0-9_-]{22})$/;

const windowOf = (now: Date) => Math.floor(now.getTime() / WINDOW_MS);
/** "card" is part of what is signed, so a code for attendance or an event is never a card. */
const sign = (studentId: string, window: number, secret: string) =>
  createHmac("sha256", secret).update(`card:${studentId}:${window}`).digest().subarray(0, SIGNATURE_BYTES);

/** The last part of the address in the QR code of a student card. Only the server knows the secret. */
export function createCardCode(studentId: string, now: Date, secret: string): { code: string; endsAt: number } {
  const window = windowOf(now);
  const signature = sign(studentId, window, secret).toString("base64url");
  return { code: `${studentId}.${window.toString(36)}.${signature}`, endsAt: (window + 1) * WINDOW_MS };
}

export type CardCheck = { ok: true; studentId: string } | { ok: false; reason: "invalid" | "expired" };

/** Checks the signature first, so an edited code is never called expired. */
export function verifyCardCode(code: string, now: Date, secret: string): CardCheck {
  const [, studentId, windowText, signature] = SHAPE.exec(code) ?? [];
  if (!studentId || !windowText || !signature) return { ok: false, reason: "invalid" };
  const window = parseInt(windowText, 36);
  const expected = sign(studentId, window, secret);
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false, reason: "invalid" };
  const age = windowOf(now) - window;
  return age >= 0 && age < CARD_VALID_WINDOWS ? { ok: true, studentId } : { ok: false, reason: "expired" };
}
