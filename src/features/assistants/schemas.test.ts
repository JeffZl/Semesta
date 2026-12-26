import { describe, expect, it } from "vitest";

import { classVacancy, decision, hoursEntry, hoursReview, unitVacancy } from "./schemas";

const ID = "2f6c6f0a-3f5b-4c1e-9d55-6d1f0a1b2c3d";
const code = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.success ? null : result.error!.issues[0]!.message;

describe("vacancies", () => {
  const form = { vacancyId: null, description: " Membantu praktikum ", places: "2", closesOn: "2026-03-10" };
  it("reads the form of a class", () => {
    expect(classVacancy.parse({ ...form, classId: ID })).toMatchObject({
      description: "Membantu praktikum",
      places: 2,
    });
    expect(code(classVacancy.safeParse({ ...form, classId: "" }))).toBe("class_required");
    expect(code(classVacancy.safeParse({ ...form, classId: ID, places: "11" }))).toBe("invalid_places");
    expect(code(classVacancy.safeParse({ ...form, classId: ID, closesOn: "2026-02-30" }))).toBe("invalid_deadline");
  });
  it("needs a place and shifts for a unit", () => {
    const unit = { ...form, unit: "Perpustakaan", location: "Gedung B", shifts: "Senin pagi" };
    expect(unitVacancy.safeParse(unit).success).toBe(true);
    expect(code(unitVacancy.safeParse({ ...unit, unit: " " }))).toBe("unit_required");
    expect(code(unitVacancy.safeParse({ ...unit, shifts: "" }))).toBe("shifts_required");
  });
});

it("needs a reason to say no, and none to say yes", () => {
  expect(decision.safeParse({ applicationId: ID, isAccepted: true, note: "" }).success).toBe(true);
  expect(code(decision.safeParse({ applicationId: ID, isAccepted: false, note: " " }))).toBe("note_required");
  const review = { applicationId: ID, entryIds: [ID], feedback: "" };
  expect(hoursReview.safeParse({ ...review, isConfirmed: true }).success).toBe(true);
  expect(code(hoursReview.safeParse({ ...review, isConfirmed: false }))).toBe("note_required");
});

it("reads the hours of a day", () => {
  const day = { applicationId: ID, entryId: null, workedOn: "2026-03-10", hours: "1,5", activity: "Asistensi" };
  expect(hoursEntry.parse(day).hours).toBe(1.5);
  expect(code(hoursEntry.safeParse({ ...day, hours: "13" }))).toBe("invalid_hours");
  expect(code(hoursEntry.safeParse({ ...day, activity: "" }))).toBe("activity_required");
});
