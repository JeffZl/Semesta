import { describe, expect, it } from "vitest";

import { campusNote, orientationDay, orientationGroup, placement } from "./schemas";

const day = {
  dayId: null,
  title: " Pembukaan ",
  date: "2026-08-20",
  startTime: "07:30",
  endTime: "15:00",
  location: "Aula Utama",
  bring: "",
  wear: "Kemeja putih",
};
const codeOf = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.error?.issues[0]?.message;

describe("a day of the PKKMB", () => {
  it("accepts a complete day, with or without hints", () => {
    expect(orientationDay.parse(day)).toMatchObject({ title: "Pembukaan", bring: "" });
  });

  it.each([
    [{ title: " " }, "title_required"],
    [{ location: "" }, "location_required"],
    [{ date: "2026-02-30" }, "invalid_dates"],
    [{ endTime: "07:30" }, "invalid_dates"],
    [{ startTime: "25:00" }, "invalid_dates"],
    [{ wear: "a".repeat(1001) }, "too_long"],
  ])("refuses %o", (change, code) => {
    expect(codeOf(orientationDay.safeParse({ ...day, ...change }))).toBe(code);
  });
});

it("says which choice is missing", () => {
  expect(codeOf(orientationGroup.safeParse({ groupId: null, mentorId: "" }))).toBe("mentor_required");
  expect(codeOf(placement.safeParse({ studentId: crypto.randomUUID(), groupId: "" }))).toBe("group_required");
  expect(codeOf(campusNote.safeParse({ noteId: null, kind: "place", title: "Perpustakaan", body: "" }))).toBe(
    "body_required",
  );
});
