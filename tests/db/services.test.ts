import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { TEST_CODE } from "./cleanup";
import { createTestUser, must, server, visitor, type TestUser } from "./helpers";

const DENIED = "42501";
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const at = (offset: number) => new Date(Date.now() + offset).toISOString();
const tag = randomUUID().slice(0, 8);
const SECRET = "Alasan pribadi mahasiswa";

const id = {
  faculty: randomUUID(),
  program: randomUUID(),
  semester: randomUUID(),
  /** Published two days ago. */
  recent: randomUUID(),
  /** Published more than a week ago. */
  old: randomUUID(),
  /** Still being taught. */
  open: randomUUID(),
  teacher: randomUUID(),
  colleague: randomUUID(),
  child: randomUUID(),
  mate: randomUUID(),
  absent: randomUUID(),
  outsider: randomUUID(),
};
const session = { child: randomUUID(), movable: randomUUID() };
const NAMES = ["child", "mate", "absent", "outsider", "teacher", "colleague", "parent", "admin"] as const;
const ROLES = ["student", "student", "student", "student", "lecturer", "lecturer", "parent", "admin"] as const;
let users: Record<(typeof NAMES)[number], TestUser>;
const call = (name: (typeof NAMES)[number]) => users[name].client;
const codeOf = async (result: PromiseLike<{ error: { message: string } | null }>) =>
  (await result).error?.message ?? null;
let activeBefore: string | undefined;

/** Tomorrow at 03:00 UTC, which is 10:00 in Jakarta. Classes and slots are placed around it. */
const base = (() => {
  const day = new Date(Date.now() + DAY);
  return Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 3);
})();
const time = (minutes: number) => new Date(base + minutes * MINUTE).toISOString();

type Step = () => PromiseLike<{ error: { message: string } | null }>;
async function run(steps: Step[]) {
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(error.message);
  }
}

beforeAll(async () => {
  const made = await Promise.all(ROLES.map((role) => createTestUser(role)));
  users = Object.fromEntries(NAMES.map((name, index) => [name, made[index]!])) as typeof users;
  activeBefore = must(await server.from("semesters").select("id").eq("is_active", true))[0]?.id;
  if (activeBefore) await server.from("semesters").update({ is_active: false }).eq("id", activeBefore);

  const code = `${TEST_CODE}V${tag}`;
  const year = 2100 + Math.floor(Math.random() * 7000);
  const courses = [randomUUID(), randomUUID(), randomUUID()];
  const classes = [
    { id: id.recent, course_id: courses[0]!, grades_published_at: at(-2 * DAY) },
    { id: id.old, course_id: courses[1]!, grades_published_at: at(-8 * DAY) },
    { id: id.open, course_id: courses[2]!, grades_published_at: null },
  ];
  const lectures = Array.from({ length: 4 }, (_, index) => ({ id: randomUUID(), number: index + 1 }));
  const enrollments = [
    ...[id.child, id.mate, id.absent].map((student_id) => ({ id: randomUUID(), student_id, class_id: id.recent })),
    { id: randomUUID(), student_id: id.child, class_id: id.old },
    { id: randomUUID(), student_id: id.child, class_id: id.open },
  ];
  await run([
    () => server.from("faculties").insert({ id: id.faculty, code, name: { id: "Fakultas" } }),
    () =>
      server.from("study_programs").insert({
        id: id.program,
        faculty_id: id.faculty,
        code,
        name: { id: "Prodi" },
        degree: "S1",
        registration_fee: 1,
        fee_per_sks: 1,
      }),
    () =>
      server.from("semesters").insert({
        id: id.semester,
        academic_year: `${year}/${year + 1}`,
        term: "ganjil",
        starts_on: "2100-01-04",
        ends_on: "2100-05-01",
        krs_opens_at: at(-HOUR),
        krs_closes_at: at(HOUR),
        is_active: true,
      }),
    () =>
      server.from("courses").insert(
        courses.map((course, index) => ({
          id: course,
          study_program_id: id.program,
          code: `${code}-${index}`,
          name: { id: "Uji" },
          sks: 3,
          recommended_semester: 1,
        })),
      ),
    () =>
      server.from("lecturers").insert([
        { id: id.teacher, profile_id: users.teacher.profileId!, nidn: `V${tag}1`, faculty_id: id.faculty },
        { id: id.colleague, profile_id: users.colleague.profileId!, nidn: `V${tag}2`, faculty_id: id.faculty },
      ]),
    () =>
      server.from("students").insert(
        (["child", "mate", "absent", "outsider"] as const).map((name, index) => ({
          id: id[name],
          profile_id: users[name].profileId!,
          nim: `V${tag}${index}`,
          study_program_id: id.program,
          advisor_id: name === "outsider" ? id.colleague : id.teacher,
          entry_year: 2099,
        })),
      ),
    () =>
      server
        .from("parent_links")
        .insert({ parent_profile_id: users.parent.profileId!, student_id: id.child, relationship: "mother" }),
    () =>
      server.from("classes").insert(
        classes.map((row) => ({
          ...row,
          semester_id: id.semester,
          lecturer_id: id.teacher,
          section: "A",
          capacity: 9,
        })),
      ),
    () =>
      server.from("class_sessions").insert([
        ...lectures.map((row) => ({
          ...row,
          class_id: id.recent,
          type: "lecture" as const,
          starts_at: at(-30 * DAY + row.number * DAY),
          ends_at: at(-30 * DAY + row.number * DAY + HOUR),
          room: "R",
        })),
        // From 10:00 to 11:00, and one that is moved around later.
        {
          id: session.child,
          class_id: id.open,
          number: 1,
          type: "lecture",
          starts_at: time(0),
          ends_at: time(60),
          room: "R",
        },
        {
          id: session.movable,
          class_id: id.open,
          number: 2,
          type: "lecture",
          starts_at: time(10 * 24 * 60),
          ends_at: time(10 * 24 * 60 + 60),
          room: "R",
        },
      ]),
    () => server.from("enrollments").insert(enrollments),
    () =>
      server.from("grades").insert(
        enrollments
          .filter(({ class_id }) => class_id !== id.open)
          .map(({ id: enrollment_id, student_id }) => ({
            enrollment_id,
            assignment_score: 80,
            uts_score: 70,
            uas_score: student_id === id.absent ? 0 : 75,
            final_score: student_id === id.absent ? 45 : 75,
            letter: student_id === id.absent ? "D" : "B+",
            points: student_id === id.absent ? 1 : 3.3,
          })),
      ),
    () =>
      server
        .from("attendance")
        .insert(
          lectures.map((row) => ({ session_id: row.id, student_id: id.absent, status: "absent", method: "closing" })),
        ),
  ]);
}, 60_000);

afterAll(async () => {
  await server.from("semesters").update({ is_active: false }).eq("id", id.semester);
  if (activeBefore) await server.from("semesters").update({ is_active: true }).eq("id", activeBefore);
});

const told = async (name: (typeof NAMES)[number]) =>
  must(
    await server
      .from("notifications")
      .select("message_key")
      .eq("profile_id", users[name].profileId!)
      .order("created_at"),
  ).map((row) => row.message_key);

it("gives nobody direct access to the tables, or to the functions behind public pages", async () => {
  for (const name of ["child", "teacher", "parent", "admin"] as const) {
    for (const table of ["service_requests", "grade_appeals", "consultation_slots"] as const) {
      expect((await call(name).from(table).select("id")).error?.code, `${name} ${table}`).toBe(DENIED);
    }
    expect((await call(name).rpc("student_card", { p_student_id: id.child })).error?.code).toBe(DENIED);
    expect((await call(name).rpc("verify_letter", { p_code: "2".repeat(12) })).error?.code).toBe(DENIED);
  }
  expect((await visitor().rpc("student_card", { p_student_id: id.child })).error?.code).toBe(DENIED);
  expect(must(await server.rpc("student_card", { p_student_id: id.child }))).toEqual([
    expect.objectContaining({ full_name: "Test student", nim: `V${tag}0`, entry_year: 2099, status: "active" }),
  ]);
});

describe("letters and cuti", () => {
  const ask = (name: (typeof NAMES)[number], kind: string, reason = SECRET) =>
    call(name).rpc("request_service", { p_kind: kind, p_reason: reason });
  const review = (name: (typeof NAMES)[number], request: string, isApproved: boolean, note = "") =>
    codeOf(call(name).rpc("review_request", { p_request_id: request, p_is_approved: isApproved, p_note: note }));
  const list = async (name: (typeof NAMES)[number]) => must(await call(name).rpc("request_list"));

  it("gives an active student one letter that anyone with its code can check", async () => {
    expect(await codeOf(ask("child", "active_letter"))).toBe("not_active");
    await run([
      () =>
        server.from("student_semesters").insert({ student_id: id.child, semester_id: id.semester, status: "active" }),
    ]);
    expect(await codeOf(ask("child", "active_letter", " "))).toBe("reason_required");
    expect(await codeOf(ask("teacher", "active_letter"))).toBe("not_allowed");
    const request = must(await ask("child", "active_letter"));
    expect(await codeOf(ask("child", "active_letter"))).toBe("already_waiting");

    // Letters are not for the dosen wali, and nobody else sees them.
    for (const name of ["teacher", "colleague", "mate", "parent"] as const) expect(await list(name), name).toEqual([]);
    for (const name of ["child", "teacher", "parent"] as const) {
      expect(await review(name, request, true), name).toBe("not_allowed");
    }
    expect(await review("admin", request, false)).toBe("note_required");
    expect(await review("admin", request, true)).toBeNull();
    expect(await review("admin", request, true)).toBe("already_decided");
    const [letter] = await list("child");
    expect(letter).toMatchObject({ status: "approved", code: expect.stringMatching(/^[2-9A-HJ-NP-Z]{12}$/) });
    expect(must(await server.rpc("verify_letter", { p_code: letter!.code }))).toEqual([
      expect.objectContaining({ full_name: "Test student", term: "ganjil" }),
    ]);
    expect(must(await server.rpc("verify_letter", { p_code: "2".repeat(12) }))).toEqual([]);
    expect(await told("child")).toContain("letter_ready");
  });

  it("asks the dosen wali first, then the admin, and never with a KRS", async () => {
    const krs = randomUUID();
    const row = { id: krs, student_id: id.child, semester_id: id.semester, status: "submitted" as const };
    const takeKrs = () => server.from("krs").insert({ ...row, status: "approved" });
    const dropKrs = () => server.from("krs").delete().eq("id", krs);
    await run([takeKrs]);
    expect(await codeOf(ask("child", "study_leave"))).toBe("has_krs");
    await run([dropKrs]);

    const request = must(await ask("child", "study_leave"));
    expect(await told("teacher")).toContain("leave_of_absence_requested");
    expect(await list("teacher")).toEqual([expect.objectContaining({ request_id: request, reason: SECRET })]);
    expect(await list("colleague")).toEqual([]);
    expect(await list("parent")).toEqual([]);

    expect(await review("admin", request, true, "Ya")).toBe("not_your_turn");
    expect(await review("colleague", request, true)).toBe("not_allowed");
    expect(await review("teacher", request, true, "Setuju")).toBeNull();
    expect(await review("teacher", request, true)).toBe("not_your_turn");
    expect(await review("admin", request, true)).toBe("reason_required");
    // A KRS that came in between.
    await run([takeKrs]);
    expect(await review("admin", request, true, "Permohonan disetujui")).toBe("has_krs");
    await run([dropKrs]);
    expect(await review("admin", request, true, "Permohonan disetujui")).toBeNull();

    expect(must(await server.from("students").select("status").eq("id", id.child).single()).status).toBe("on_leave");
    // The parent follows the status, but never reads what the student wrote.
    const history = must(await call("parent").rpc("status_history", { p_student_id: id.child }));
    expect(history.find((item) => item.status === "on_leave")?.reason).toBe("Permohonan disetujui");
    expect(JSON.stringify(history)).not.toContain(SECRET);
    await run([
      () => server.from("students").update({ status: "active" }).eq("id", id.child),
      () => server.from("student_semesters").delete().eq("student_id", id.child),
    ]);
  });

  it("can be withdrawn by the student alone, until it is decided", async () => {
    const request = must(await ask("mate", "study_leave"));
    const withdraw = (name: (typeof NAMES)[number]) =>
      codeOf(call(name).rpc("withdraw_request", { p_request_id: request }));
    for (const name of ["child", "teacher", "admin"] as const) expect(await withdraw(name), name).toBe("not_allowed");
    expect(await withdraw("mate")).toBeNull();
    const again = must(await ask("mate", "study_leave"));
    expect(await review("teacher", again, false)).toBe("note_required");
    expect(await review("teacher", again, false, "Bicarakan dulu dengan saya")).toBeNull();
    expect(await codeOf(call("mate").rpc("withdraw_request", { p_request_id: again }))).toBe("already_decided");
    expect(await told("mate")).toContain("request_rejected");
  });
});

describe("grade appeals", () => {
  const appeal = (name: (typeof NAMES)[number], classId = id.recent, reason = SECRET) =>
    call(name).rpc("appeal_grade", { p_class_id: classId, p_reason: reason });
  const answer = (
    name: (typeof NAMES)[number],
    appealId: string,
    scores?: Record<string, unknown>,
    note = "Sudah dicek",
  ) =>
    codeOf(
      call(name).rpc("answer_appeal", {
        p_appeal_id: appealId,
        p_note: note,
        ...(scores ? { p_scores: scores as Record<string, number> } : {}),
      }),
    );
  const confirm = (name: (typeof NAMES)[number], appealId: string, isConfirmed: boolean, note = "") =>
    codeOf(call(name).rpc("confirm_appeal", { p_appeal_id: appealId, p_is_confirmed: isConfirmed, p_note: note }));
  const list = async (name: (typeof NAMES)[number]) => must(await call(name).rpc("appeal_list"));
  const grades = async () =>
    new Map(
      must(
        await server
          .from("grades")
          .select("assignment_score, uts_score, uas_score, final_score, letter, points, enrollments!inner(student_id)")
          .eq("enrollments.class_id", id.recent),
      ).map(({ enrollments, ...row }) => [enrollments.student_id, row]),
    );
  const scores = { assignment: 80, uts: 70, uas: 95 };

  it("changes one grade only, after the lecturer and an admin, and logs it", async () => {
    expect(must(await call("child").rpc("appealable_classes")).map((row) => row.class_id)).toEqual([id.recent]);
    expect(await codeOf(appeal("child", id.old))).toBe("appeal_closed");
    expect(await codeOf(appeal("child", id.open))).toBe("grades_open");
    expect(await codeOf(appeal("outsider"))).toBe("not_allowed");
    expect(await codeOf(appeal("child", id.recent, ""))).toBe("reason_required");
    const [first, second] = await Promise.all([appeal("child"), appeal("child")]);
    expect([first.error?.message, second.error?.message].filter(Boolean)).toEqual(["already_appealed"]);
    const appealId = (first.data ?? second.data)!;
    expect(must(await call("child").rpc("appealable_classes"))).toEqual([]);
    for (const name of ["colleague", "mate", "parent"] as const) expect(await list(name), name).toEqual([]);

    const before = await grades();
    expect(await confirm("admin", appealId, true)).toBe("not_your_turn");
    for (const name of ["colleague", "child", "admin"] as const) {
      expect(await answer(name, appealId, scores), name).toBe("not_allowed");
    }
    expect(await answer("teacher", appealId, { ...scores, uas: 101 })).toBe("invalid_score");
    expect(await answer("teacher", appealId, { assignment: 80, uts: 70 })).toBe("invalid_score");
    expect(await answer("teacher", appealId, { ...scores, uas: 75 })).toBe("nothing_changed");
    expect(await answer("teacher", appealId, scores)).toBeNull();
    expect(await answer("teacher", appealId, scores)).toBe("already_decided");
    // Nothing has changed yet, and the student does not see the proposal.
    expect(await grades()).toEqual(before);
    expect(await list("child")).toEqual([
      expect.objectContaining({ status: "admin", after: null, lecturer_note: null }),
    ]);

    for (const name of ["teacher", "child"] as const) expect(await confirm(name, appealId, true), name).not.toBeNull();
    expect(await grades()).toEqual(before);
    expect(await confirm("admin", appealId, true)).toBeNull();
    const after = await grades();
    expect(after.get(id.child)).toEqual({
      assignment_score: 80,
      uts_score: 70,
      uas_score: 95,
      final_score: 83,
      letter: "A-",
      points: 3.7,
    });
    for (const student of [id.mate, id.absent]) expect(after.get(student)).toEqual(before.get(student));
    // The class stays published, so nobody else loses sight of their grade.
    const found = must(await server.from("classes").select("grades_published_at").eq("id", id.recent).single());
    expect(found.grades_published_at).not.toBeNull();
    const logs = must(
      await server
        .from("audit_logs")
        .select("action, before, after, reason")
        .eq("actor_id", users.admin.profileId!)
        .eq("entity", "grade"),
    );
    expect(logs).toEqual([
      {
        action: "grade_changed",
        before: { assignment: 80, uts: 70, uas: 75 },
        after: { assignment: 80, uts: 70, uas: 95 },
        reason: "Sudah dicek",
      },
    ]);
    expect(await list("child")).toEqual([
      expect.objectContaining({ status: "corrected", lecturer_note: "Sudah dicek" }),
    ]);
    expect(await told("child")).toContain("appeal_corrected");
  });

  it("does not overwrite a grade that moved, and can be refused with a note", async () => {
    const appealId = must(await appeal("mate"));
    expect(await answer("teacher", appealId, scores)).toBeNull();
    const enrollment = must(
      await server.from("enrollments").select("id").eq("class_id", id.recent).eq("student_id", id.mate).single(),
    ).id;
    await run([() => server.from("grades").update({ uts_score: 71 }).eq("enrollment_id", enrollment)]);
    expect(await confirm("admin", appealId, true)).toBe("grade_moved");
    expect(await confirm("admin", appealId, false)).toBe("note_required");
    expect(await confirm("admin", appealId, false, "Nilai sudah berubah")).toBeNull();
    expect((await grades()).get(id.mate)).toMatchObject({ uts_score: 71, uas_score: 75, letter: "B+" });
    expect(await told("mate")).toContain("appeal_refused");
  });

  it("never gives a UAS score to someone who could not sit it", async () => {
    const appealId = must(await appeal("absent"));
    expect(await list("teacher")).toContainEqual(
      expect.objectContaining({ appeal_id: appealId, is_uas_blocked: true }),
    );
    expect(await answer("teacher", appealId, scores)).toBe("uas_blocked");
    expect(await answer("teacher", appealId, undefined, " ")).toBe("note_required");
    expect(await answer("teacher", appealId)).toBeNull();
    expect(await told("absent")).toContain("appeal_kept");
    expect((await grades()).get(id.absent)).toMatchObject({ uas_score: 0, letter: "D" });
  });
});

describe("consultations", () => {
  const open = (
    name: (typeof NAMES)[number],
    minutes: number,
    { count = 1, length = 30, mode = "onsite" as "onsite" | "online", place = "R204" } = {},
  ) =>
    call(name).rpc("open_consultation_slots", {
      p_starts_at: time(minutes),
      p_minutes: length,
      p_count: count,
      p_mode: mode,
      p_room: mode === "onsite" ? place : "",
      p_meeting_url: mode === "online" ? place : "",
    });
  const free = async (name: (typeof NAMES)[number]) => must(await call(name).rpc("free_consultation_slots"));
  const book = (name: (typeof NAMES)[number], slotId: string, topic = "Topik uji") =>
    codeOf(call(name).rpc("book_consultation", { p_slot_id: slotId, p_topic: topic }));
  const mine = async (name: (typeof NAMES)[number]) => must(await call(name).rpc("my_consultations"));
  const giveBack = (name: (typeof NAMES)[number], slotId: string) =>
    codeOf(call(name).rpc("give_back_consultation", { p_slot_id: slotId }));
  const cancel = (name: (typeof NAMES)[number], slotId: string, reason = "") =>
    codeOf(call(name).rpc("cancel_consultation", { p_slot_id: slotId, p_reason: reason }));

  it("opens slots that fit the timetable of the lecturer", async () => {
    expect(await codeOf(open("child", 120))).toBe("not_allowed");
    expect(await codeOf(open("teacher", 120, { length: 25 }))).toBe("invalid_slots");
    expect(await codeOf(open("teacher", 120, { count: 9 }))).toBe("invalid_slots");
    expect(await codeOf(open("teacher", -3 * 24 * 60))).toBe("invalid_time");
    expect(await codeOf(open("teacher", 120, { place: " " }))).toBe("room_required");
    expect(await codeOf(open("teacher", 120, { mode: "online", place: "http://example.com" }))).toBe(
      "meeting_url_required",
    );
    // The class is from 0 to 60. Right after it is fine.
    expect(await codeOf(open("teacher", 30, { count: 2 }))).toBe("lecturer_busy");
    expect(must(await open("teacher", 60, { count: 3 }))).toBe(3);
    expect(await codeOf(open("teacher", 120))).toBe("lecturer_busy");
    expect(must(await open("teacher", 180, { mode: "online", place: "https://meet.example.com/uji" }))).toBe(1);
    expect(await free("child")).toHaveLength(4);
    // Only for advisees. The meeting link is not in the list.
    expect(await free("outsider")).toEqual([]);
    expect(await free("parent")).toEqual([]);
    expect(JSON.stringify(await free("child"))).not.toContain("meet.example.com");
    expect((await told("child")).filter((key) => key === "consultation_open")).toHaveLength(1);
  });

  it("gives a slot to one student only, however fast the others are", async () => {
    const [slot, next, third] = await free("child");
    expect(await book("child", slot!.slot_id, " ")).toBe("topic_required");
    expect(await book("outsider", slot!.slot_id)).toBe("not_allowed");
    const names = ["child", "mate", "absent"] as const;
    const results = await Promise.all(names.map((name) => book(name, slot!.slot_id)));
    expect(results.filter((code) => code === null)).toHaveLength(1);
    expect(results.filter((code) => code === "slot_taken")).toHaveLength(2);
    const winner = names[results.indexOf(null)]!;
    const [second, last] = names.filter((name) => name !== winner) as [(typeof names)[number], (typeof names)[number]];
    expect(await book(winner, next!.slot_id)).toBe("has_booking");
    // Two slots at the same moment by one student.
    const both = await Promise.all([book(second, next!.slot_id), book(second, third!.slot_id)]);
    expect(both.toSorted()).toEqual(["has_booking", null].toSorted());

    // The topic is between the two of them.
    expect((await mine("teacher")).filter((row) => row.is_booked)).toHaveLength(2);
    expect(await mine(winner)).toEqual([expect.objectContaining({ slot_id: slot!.slot_id, topic: "Topik uji" })]);
    for (const name of [last, "colleague", "parent", "admin"] as const) expect(await mine(name), name).toEqual([]);
    expect(await told("teacher")).toContain("consultation_booked");

    // Given back, it is free for the last one.
    expect(await giveBack(last, slot!.slot_id)).toBe("not_allowed");
    expect(await giveBack(winner, slot!.slot_id)).toBeNull();
    expect(await book(last, slot!.slot_id)).toBeNull();
  });

  it("never clashes with a class of the student, a moved class, or a sidang", async () => {
    // A class of someone else, that only the child attends.
    const other = randomUUID();
    const course = must(await server.from("classes").select("course_id").eq("id", id.old).single()).course_id;
    await run([
      () => server.from("consultation_slots").delete().eq("lecturer_id", id.teacher),
      () =>
        server.from("classes").insert({
          id: other,
          course_id: course,
          semester_id: id.semester,
          lecturer_id: id.colleague,
          section: "Z",
          capacity: 9,
        }),
      () => server.from("enrollments").insert({ class_id: other, student_id: id.child }),
      () =>
        server.from("class_sessions").insert({
          class_id: other,
          number: 1,
          type: "lecture",
          starts_at: time(120),
          ends_at: time(180),
          room: "R",
        }),
    ]);
    must(await open("teacher", 120, { count: 4 }));
    const slots = await free("child");
    expect(slots.map((row) => row.is_clash)).toEqual([true, true, false, false]);
    expect(await book("child", slots[0]!.slot_id)).toBe("student_busy");
    expect(await book("child", slots[2]!.slot_id)).toBeNull();

    const move = (from: number) =>
      codeOf(
        call("teacher").rpc("reschedule_session", {
          p_session_id: session.movable,
          p_starts_at: time(from),
          p_ends_at: time(from + 60),
          p_mode: "onsite",
          p_room: `R${tag}`,
          p_meeting_url: "",
          p_reason: "Uji",
        }),
      );
    // Slots are at 120, 150, 180 (booked), and 210.
    expect(await move(150)).toBe("lecturer_busy");
    expect(await free("mate")).toHaveLength(3);
    // On top of free slots the class wins, and they go away.
    expect(await move(100)).toBeNull();
    expect((await free("mate")).map((row) => Date.parse(row.starts_at))).toEqual([Date.parse(time(210))]);

    const thesis = randomUUID();
    const defense = async (lecturer: string, from: number) => {
      const defenseId = randomUUID();
      await run([
        () =>
          server.from("thesis_defenses").insert({
            id: defenseId,
            thesis_id: thesis,
            attempt: 1,
            starts_at: time(from),
            ends_at: time(from + 30),
            room: "R",
          }),
      ]);
      const code = await codeOf(
        server.from("thesis_scores").insert({ defense_id: defenseId, lecturer_id: lecturer, role: "examiner" }),
      );
      await run([() => server.from("thesis_defenses").delete().eq("id", defenseId)]);
      return code;
    };
    await run([
      () =>
        server.from("theses").insert({
          id: thesis,
          student_id: id.child,
          title: "Uji",
          abstract: "Uji",
          status: "defense",
          preferred_supervisor_id: id.teacher,
        }),
    ]);
    expect(await defense(id.teacher, 180)).toBe("lecturer_busy");
    expect(await defense(id.colleague, 180)).toBe("student_busy");
    expect(await defense(id.teacher, 210)).toBeNull();
    expect(await free("mate")).toEqual([]);
  });

  it("is cancelled with a reason, and gets a note once it has started", async () => {
    const [slot] = (await mine("teacher")).filter((row) => row.is_booked);
    const note = (name: (typeof NAMES)[number], value: string) =>
      codeOf(call(name).rpc("save_consultation_note", { p_slot_id: slot!.slot_id, p_note: value }));
    expect(await note("teacher", "Catatan")).toBe("too_early");
    expect(await cancel("colleague", slot!.slot_id, "Uji")).toBe("not_allowed");
    expect(await cancel("child", slot!.slot_id, "Uji")).toBe("not_allowed");
    expect(await cancel("teacher", slot!.slot_id)).toBe("reason_required");

    await run([
      () =>
        server
          .from("consultation_slots")
          .update({ starts_at: at(-HOUR), ends_at: at(-30 * MINUTE) })
          .eq("id", slot!.slot_id),
    ]);
    expect(await giveBack("child", slot!.slot_id)).toBe("too_late");
    expect(await cancel("teacher", slot!.slot_id, "Uji")).toBe("too_late");
    expect(await note("child", "Catatan")).toBe("not_allowed");
    expect(await note("teacher", "Catatan")).toBeNull();
    expect((await mine("child"))[0]?.note).toBe("Catatan");
    expect(await told("child")).toContain("consultation_note");

    // After the first meeting the student can book again, and hears about a cancellation.
    must(await open("teacher", 300));
    const [later] = await free("child");
    expect(await book("child", later!.slot_id)).toBeNull();
    expect(await cancel("teacher", later!.slot_id, "Rapat mendadak")).toBeNull();
    expect((await mine("child")).find((row) => row.slot_id === later!.slot_id)?.cancel_reason).toBe("Rapat mendadak");
    expect(await told("child")).toContain("consultation_cancelled");
  });
});
