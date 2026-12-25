import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { gradeSchema, placeSchema, reviewSchema } from "./schemas";

const ID = randomUUID();
const codeOf = (parsed: { success: boolean; error?: { issues: { message: string }[] } }) =>
  parsed.success ? null : parsed.error!.issues[0]!.message;

describe("the internship forms", () => {
  const place = {
    enrollmentId: ID,
    place: " Kantor Contoh ",
    location: "Bandung",
    plan: "Membuat aplikasi",
    mentor: "Budi",
    startsOn: "2030-01-07",
    endsOn: "2030-03-07",
  };

  it("take a complete place, and name the first field that is wrong", () => {
    expect(placeSchema.parse(place).place).toBe("Kantor Contoh");
    expect(codeOf(placeSchema.safeParse({ ...place, place: " " }))).toBe("place_required");
    expect(codeOf(placeSchema.safeParse({ ...place, mentor: "" }))).toBe("mentor_required");
    for (const endsOn of ["", "2030-02-30", place.startsOn, "2029-12-31"]) {
      expect(codeOf(placeSchema.safeParse({ ...place, endsOn })), endsOn).toBe("invalid_dates");
    }
  });

  it("ask for a note only when an entry goes back", () => {
    const review = { internshipId: ID, entryIds: [ID], note: "" };
    expect(codeOf(reviewSchema.safeParse({ ...review, isConfirmed: true }))).toBeNull();
    expect(codeOf(reviewSchema.safeParse({ ...review, isConfirmed: false }))).toBe("note_required");
    expect(codeOf(reviewSchema.safeParse({ ...review, entryIds: [], isConfirmed: true }))).toBe("not_allowed");
  });

  it("read scores with a comma or a point, and refuse everything else", () => {
    const grade = { internshipId: ID, field: "82,5", supervisor: "90" };
    expect(gradeSchema.parse(grade)).toMatchObject({ field: 82.5, supervisor: 90 });
    for (const field of ["", "101", "-1", "abc"]) {
      expect(codeOf(gradeSchema.safeParse({ ...grade, field })), field).toBe("invalid_score");
    }
  });
});
