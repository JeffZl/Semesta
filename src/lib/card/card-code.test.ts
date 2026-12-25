import { describe, expect, it } from "vitest";

import { createCode, verifyCode } from "@/lib/attendance/qr-code";

import { createCardCode, verifyCardCode } from "./card-code";

const SECRET = "test-secret";
const ID = "0b9f2a4e-5c1d-4e8a-9f3b-7a6c5d4e3f21";
const OTHER = "1b9f2a4e-5c1d-4e8a-9f3b-7a6c5d4e3f21";
const NOW = new Date("2026-12-31T16:59:30Z");
const later = (seconds: number) => new Date(NOW.getTime() + seconds * 1000);
const { code, endsAt } = createCardCode(ID, NOW, SECRET);

describe("the code of a student card", () => {
  it("works for a few minutes, and then an old screenshot stops working", () => {
    expect(endsAt).toBe(later(30).getTime());
    for (const seconds of [0, 60, 4 * 60 + 29]) {
      expect(verifyCardCode(code, later(seconds), SECRET), `${seconds}`).toEqual({ ok: true, studentId: ID });
    }
    for (const seconds of [4 * 60 + 30, 3600, -60]) {
      expect(verifyCardCode(code, later(seconds), SECRET), `${seconds}`).toEqual({ ok: false, reason: "expired" });
    }
  });

  it("cannot be edited", () => {
    const [, window, signature] = code.split(".") as [string, string, string];
    const newer = (parseInt(window, 36) + 1).toString(36);
    for (const edited of [
      `${OTHER}.${window}.${signature}`,
      `${ID}.${newer}.${signature}`,
      `${ID}.${window}.${"A".repeat(22)}`,
      `${ID}.${window}`,
      "",
      createCardCode(ID, NOW, "another-secret").code,
    ]) {
      expect(verifyCardCode(edited, NOW, SECRET), edited).toEqual({ ok: false, reason: "invalid" });
    }
  });

  it("is not a code for attendance, and the other way around", () => {
    const attendance = createCode("attendance", ID, NOW, SECRET).code;
    expect(verifyCardCode(attendance, NOW, SECRET).ok).toBe(false);
    expect(verifyCardCode(attendance.split(".").slice(1).join("."), NOW, SECRET).ok).toBe(false);
    expect(verifyCode(code, NOW, SECRET).ok).toBe(false);
  });
});
