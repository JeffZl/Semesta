import { describe, expect, it } from "vitest";

import { createCode, upcomingCodes, verifyCode } from "./qr-code";

const SECRET = "a secret for tests";
const SESSION = "00000000-0000-4000-a000-000000000001";
const OTHER = "00000000-0000-4000-a000-000000000002";
const START = new Date("2026-12-24T13:00:00.000+07:00");
const after = (seconds: number) => new Date(START.getTime() + seconds * 1000);
const { code, endsAt } = createCode("attendance", SESSION, START, SECRET);
const check = (text: string, seconds = 0, secret = SECRET) => verifyCode(text, after(seconds), secret);

describe("attendance code", () => {
  it("works in its own window and the next one, and then never again", () => {
    expect(endsAt).toBe(after(10).getTime());
    for (const seconds of [0, 9.999, 10, 19.999])
      expect(check(code, seconds)).toEqual({ ok: true, kind: "attendance", id: SESSION });
    for (const seconds of [20, 60, 86_400]) expect(check(code, seconds)).toEqual({ ok: false, reason: "expired_code" });
  });

  it("changes every window", () => {
    expect(createCode("attendance", SESSION, after(9), SECRET).code).toBe(code);
    expect(createCode("attendance", SESSION, after(10), SECRET).code).not.toBe(code);
  });

  it("does not accept a code from the future", () => {
    expect(check(createCode("attendance", SESSION, after(10), SECRET).code).ok).toBe(false);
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

  it("does not mix up a class session and an event, even with the same ID", () => {
    const event = createCode("event", SESSION, START, SECRET).code;
    expect(check(event)).toEqual({ ok: true, kind: "event", id: SESSION });
    for (const text of [event.replace("SEMESTA1E", "SEMESTA1"), code.replace("SEMESTA1", "SEMESTA1E")])
      expect(check(text)).toEqual({ ok: false, reason: "invalid_code" });
  });

  it("does not mix up an event and a ceremony, even with the same ID", () => {
    const event = createCode("event", SESSION, START, SECRET).code;
    const ceremony = createCode("ceremony", SESSION, START, SECRET).code;
    expect(check(ceremony)).toEqual({ ok: true, kind: "ceremony", id: SESSION });
    for (const text of [ceremony.replace("SEMESTA1W", "SEMESTA1E"), event.replace("SEMESTA1E", "SEMESTA1W")])
      expect(check(text)).toEqual({ ok: false, reason: "invalid_code" });
  });

  it("does not mix up a day of the PKKMB and anything else, even with the same ID", () => {
    const orientation = createCode("orientation", SESSION, START, SECRET).code;
    expect(check(orientation)).toEqual({ ok: true, kind: "orientation", id: SESSION });
    for (const prefix of ["SEMESTA1", "SEMESTA1E", "SEMESTA1W"])
      expect(check(orientation.replace("SEMESTA1P", prefix))).toEqual({ ok: false, reason: "invalid_code" });
    expect(check(code.replace("SEMESTA1", "SEMESTA1P"))).toEqual({ ok: false, reason: "invalid_code" });
  });

  it("prepares the next code before this one ends", () => {
    const [current, next] = upcomingCodes("event", SESSION, after(3), SECRET);
    expect(current).toEqual({ code: createCode("event", SESSION, START, SECRET).code, startsIn: -3000, endsIn: 7000 });
    expect(next).toEqual({
      code: createCode("event", SESSION, after(10), SECRET).code,
      startsIn: 7000,
      endsIn: 17_000,
    });
  });
});
