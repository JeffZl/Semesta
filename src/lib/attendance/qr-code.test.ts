import { describe, expect, it } from "vitest";

import { createAttendanceCode, verifyAttendanceCode } from "./qr-code";

const SECRET = "a secret for tests";
const SESSION = "00000000-0000-4000-a000-000000000001";
const OTHER = "00000000-0000-4000-a000-000000000002";
const START = new Date("2026-12-24T13:00:00.000+07:00");
const after = (seconds: number) => new Date(START.getTime() + seconds * 1000);
const { code, endsAt } = createAttendanceCode(SESSION, START, SECRET);
const check = (text: string, seconds = 0, secret = SECRET) => verifyAttendanceCode(text, after(seconds), secret);

describe("attendance code", () => {
  it("works in its own window and the next one, and then never again", () => {
    expect(endsAt).toBe(after(10).getTime());
    for (const seconds of [0, 9.999, 10, 19.999])
      expect(check(code, seconds)).toEqual({ ok: true, sessionId: SESSION });
    for (const seconds of [20, 60, 86_400]) expect(check(code, seconds)).toEqual({ ok: false, reason: "expired_code" });
  });

  it("changes every window", () => {
    expect(createAttendanceCode(SESSION, after(9), SECRET).code).toBe(code);
    expect(createAttendanceCode(SESSION, after(10), SECRET).code).not.toBe(code);
  });

  it("does not accept a code from the future", () => {
    expect(check(createAttendanceCode(SESSION, after(10), SECRET).code).ok).toBe(false);
  });

  it("refuses a code that was edited in any part", () => {
    const [prefix, , window, signature] = code.split(".") as [string, string, string, string];
    const later = (parseInt(window, 36) + 6).toString(36);
    const edited = [
      [prefix, OTHER, window, signature],
      [prefix, SESSION, later, signature],
      [prefix, SESSION, window, `${signature.startsWith("A") ? "B" : "A"}${signature.slice(1)}`],
      ["SEMESTA2", SESSION, window, signature],
      [prefix, SESSION.toUpperCase().replace("A", "a"), window, `${signature}A`],
      [prefix, SESSION, window],
    ].map((parts) => parts.join("."));
    for (const text of [...edited, "", "https://example.com", `${code}\n`, ` ${code}`]) {
      expect(check(text, 1), text).toEqual({ ok: false, reason: "invalid_code" });
    }
    // Moving the time forward does not bring an old code back to life.
    expect(check(edited[1]!, 60)).toEqual({ ok: false, reason: "invalid_code" });
  });

  it("refuses a code signed with another secret", () => {
    expect(check(code, 0, "another secret")).toEqual({ ok: false, reason: "invalid_code" });
  });
});
