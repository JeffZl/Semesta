import { createFormatter, createTranslator } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import { examCard } from "@/features/exams/text";
import type { OwnExam } from "@/features/exams/queries";
import { krsPaper } from "@/features/krs/text";
import type { KrsStatus, OfferedClass } from "@/features/krs/types";

import messages from "../../../messages/id.json";

vi.mock("server-only", () => ({}));
vi.mock("@/features/exams/queries", () => ({}));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "id",
  getTranslations: async (namespace: "krs") =>
    createTranslator({ locale: "id", messages, namespace, timeZone: "Asia/Jakarta" }),
  getFormatter: async () => createFormatter({ locale: "id", timeZone: "Asia/Jakarta" }),
}));

const student = {
  id: "s",
  name: "Sari Contoh",
  nim: "2410001",
  program: { id: "Informatika" },
  faculty: { id: "Teknologi Informasi" },
  degree: "S1",
  advisor: "Dr. Budi Contoh",
};
const semester = { term: "ganjil" as const, academic_year: "2026/2027" };

const offered = (id: string, sks: number): OfferedClass => ({
  id,
  courseId: `course-${id}`,
  code: `IF${id}`,
  name: { id: `Mata kuliah ${id}` },
  section: "A",
  sks,
  isRequired: true,
  kind: "regular",
  recommendedSemester: 1,
  hasSyllabus: true,
  lecturerName: "Dr. Budi Contoh",
  requires: [],
  meetings: [{ weekday: 1, startTime: "07:30", endTime: "10:00" }],
  room: "A201",
  capacity: 30,
  taken: 1,
  waiting: 0,
  place: null,
});
const krs = (status: KrsStatus) => ({
  id: "k",
  status,
  classIds: ["1", "2"],
  submittedAt: "2026-08-20T03:00:00Z",
  reviewedAt: "2026-08-21T03:00:00Z",
  note: null,
});

describe("the KRS as a paper", () => {
  const paperOf = (saved: ReturnType<typeof krs> | null) =>
    krsPaper({ student, semester, krs: saved, offer: [offered("1", 3), offered("2", 4), offered("3", 2)] });

  it("does not exist before the approval", async () => {
    for (const status of ["draft", "submitted", "rejected"] as const) expect(await paperOf(krs(status))).toBeNull();
    expect(await paperOf(null)).toBeNull();
  });

  it("names the dosen wali and only the approved classes", async () => {
    const paper = (await paperOf(krs("approved")))!;
    expect(paper.watermark).toBe("DEMO");
    expect(paper.identity.map(({ value }) => value)).toContain("Dr. Budi Contoh");
    expect(paper.rows.map(({ id }) => id)).toEqual(["1", "2"]);
    expect(paper.rows[0]!.cells).toMatchObject({ class: "IF1 A", room: "A201", sks: "3" });
    expect(paper.rows[0]!.cells.time).toMatch(/^Senin, 07.30.10.00$/);
    expect(paper.totals[0]!.value).toBe("7");
  });
});

describe("the exam card", () => {
  const exam = (change: Partial<OwnExam>): OwnExam => ({
    id: "e",
    type: "uas",
    course: { id: "Basis Data" },
    section: "A",
    startsAt: "2026-12-14T00:30:00Z",
    endsAt: "2026-12-14T02:30:00Z",
    isCancelled: false,
    room: "B101",
    seat: 12,
    absences: 0,
    canSit: true,
    ...change,
  });
  const cardOf = (type: "uts" | "uas", exams: OwnExam[]) => examCard({ type, student, semester, exams });

  it("shows only the exams of its own kind, with the seat", async () => {
    const card = (await cardOf("uas", [exam({}), exam({ id: "u", type: "uts" })]))!;
    expect(card.watermark).toBe("DEMO");
    expect(card.rows).toHaveLength(1);
    expect(card.rows[0]!.cells).toMatchObject({ course: "Basis Data, kelas A", room: "B101", seat: "12" });
    expect(card.rows[0]!.note).toBeUndefined();
    expect(await cardOf("uts", [exam({})])).toBeNull();
  });

  it("marks a course below 75% attendance and gives no seat for it", async () => {
    const card = (await cardOf("uas", [exam({ absences: 4, canSit: false })]))!;
    expect(card.rows[0]!.note).toBe("Tidak bisa ikut UAS: alpa 4 kali, batasnya 3.");
    expect(card.rows[0]!.cells.seat).toBe("-");
  });

  it("says when there is no seat yet, or no exam", async () => {
    const card = (await cardOf("uas", [exam({ seat: null }), exam({ id: "c", isCancelled: true })]))!;
    expect(card.rows.map(({ cells }) => cells.seat)).toEqual(["Belum dibagikan", "-"]);
    expect(card.rows[1]!.note).toBe("Ujian ini dibatalkan.");
  });
});
