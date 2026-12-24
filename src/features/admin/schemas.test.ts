import { describe, expect, it } from "vitest";

import { SCHEMAS, type Entity, type FormValues } from "./schemas";

const ID = "3f2b8c1e-6a4d-4c0b-9c55-0d5f0c1f7a11";
const errorsOf = (entity: Entity, values: FormValues) =>
  SCHEMAS[entity].safeParse(values).error?.issues.map((issue) => `${issue.path[0] as string}: ${issue.message}`) ?? [];

const semester = {
  firstYear: "2026",
  term: "ganjil",
  startsOn: "2026-11-16",
  endsOn: "2027-03-21",
  krsOpensOn: "2026-11-02",
  krsLastDay: "2026-11-15",
};

describe("admin forms", () => {
  it("turn text into checked values", () => {
    expect(SCHEMAS.semester.parse(semester)).toMatchObject({ firstYear: 2026, startsOn: "2026-11-16" });
    expect(SCHEMAS.faculty.parse({ code: " FTI ", nameId: " Fakultas " })).toEqual({
      code: "FTI",
      nameId: "Fakultas",
      nameEn: "",
      nameZh: "",
    });
  });

  it("name the field and the reason", () => {
    expect(errorsOf("faculty", { code: "F TI", nameId: " " })).toEqual(["code: invalid_code", "nameId: required"]);
    expect(errorsOf("semester", { ...semester, startsOn: "2026-11-17" })).toEqual(["startsOn: not_monday"]);
    expect(errorsOf("semester", { ...semester, endsOn: "2026-11-01" })).toEqual(["endsOn: end_before_start"]);
    expect(errorsOf("semester", { ...semester, endsOn: "2027-02-30" })).toEqual(["endsOn: invalid_date"]);
    expect(errorsOf("class", { lecturerId: "", section: "A", capacity: "0" })).toEqual([
      "lecturerId: required",
      "capacity: invalid_number",
    ]);
  });

  it("let a thesis class leave out its weekly time, and a student their advisor", () => {
    const thesis = { semesterId: ID, courseId: ID, lecturerId: ID, section: "A", capacity: "5" };
    const parsed = SCHEMAS.newClass.parse({ ...thesis, weekday: "", startTime: "", endTime: "", room: "" });
    expect(parsed).toMatchObject({ weekday: null, startTime: null, endTime: null, room: "" });
    expect(SCHEMAS.newClass.parse({ ...thesis, weekday: "3", startTime: "13:00" })).toMatchObject({ weekday: 3 });
    const student = { fullName: "Uji", number: "261", programId: ID, entryYear: "2026", advisorId: "" };
    expect(SCHEMAS.student.parse(student).advisorId).toBeNull();
  });
});
