import { describe, expect, it } from "vitest";

import { applySchema, gradeSchema, reviewSchema } from "./schemas";

const ID = "6b0f3f8e-6a0c-4c8f-9f43-0d1c5e6a7b80";
const code = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.success ? null : result.error!.issues[0]!.message;

describe("the forms of an MBKM", () => {
  const form = {
    kind: "exchange",
    place: " Universitas Contoh ",
    location: "Kota Contoh",
    plan: "Kuliah",
    courseIds: [ID],
  };

  it("needs a kind, a place, a plan, and at least one course", () => {
    expect(applySchema.parse(form).place).toBe("Universitas Contoh");
    expect(code(applySchema.safeParse({ ...form, kind: "" }))).toBe("kind_required");
    expect(code(applySchema.safeParse({ ...form, place: "  " }))).toBe("place_required");
    expect(code(applySchema.safeParse({ ...form, courseIds: [] }))).toBe("courses_required");
  });

  it("needs a note for a no, and none for a yes", () => {
    const review = { mbkmId: ID, isApproved: false, note: " ", supervisorId: "" };
    expect(code(reviewSchema.safeParse(review))).toBe("note_required");
    expect(reviewSchema.parse({ ...review, isApproved: true })).toMatchObject({ note: "", supervisorId: null });
  });

  it("reads scores with a comma, and refuses an empty or a wrong one", () => {
    expect(gradeSchema.parse({ mbkmId: ID, scores: { [ID]: "87,5" } }).scores).toEqual({ [ID]: 87.5 });
    for (const score of ["", "101", "A"]) {
      expect(code(gradeSchema.safeParse({ mbkmId: ID, scores: { [ID]: score } }))).toBe("invalid_score");
    }
  });
});
