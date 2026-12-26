import { randomUUID } from "node:crypto";

import { beforeAll, describe, expect, it } from "vitest";

import { addDays, jakartaDate } from "@/lib/academic/dates";

import { TEST_CODE } from "./cleanup";
import { createTestUser, must, server, visitor, type TestUser } from "./helpers";

const DENIED = "42501";
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const MINUTE = 60 * 1000;
const at = (offset: number) => new Date(Date.now() + offset).toISOString();
const tag = randomUUID().slice(0, 8);
// The generated types do not know that these may be null.
const NONE = null as unknown as string;

const id = {
  faculty: randomUUID(),
  program: randomUUID(),
  course: randomUUID(),
  mine: randomUUID(),
  theirs: randomUUID(),
  before: randomUUID(),
  live: randomUUID(),
  elsewhere: randomUUID(),
  due: randomUUID(),
  theirWork: randomUUID(),
  submission: randomUUID(),
  secondSubmission: randomUUID(),
  theirSubmission: randomUUID(),
  teacher: randomUUID(),
  colleague: randomUUID(),
};

/** Both had an A in the course, so each of them could get the last place. */
let assistant: TestUser;
let rival: TestUser;
/** Takes the class now. */
let enrolled: TestUser;
/** Had only a B in the course, and an IPK of 3.00. */
let modest: TestUser;
/** Had a C, so the IPK is too low for everything. */
let weak: TestUser;
let teacher: TestUser;
let colleague: TestUser;
let admin: TestUser;
/** Of the assistant. */
let parent: TestUser;
const studentId: Record<string, string> = {};
let active: { id: string; starts_on: string; ends_on: string };
let past: { id: string; starts_on: string; ends_on: string };

beforeAll(async () => {
  [assistant, rival, enrolled, modest, weak, teacher, colleague, admin, parent] = (await Promise.all(
    (["student", "student", "student", "student", "student", "lecturer", "lecturer", "admin", "parent"] as const).map(
      (role) => createTestUser(role),
    ),
  )) as [TestUser, TestUser, TestUser, TestUser, TestUser, TestUser, TestUser, TestUser, TestUser];
  // The active semester counts here. Everything is marked as a demo row, so a Reset simply removes it.
  const semesters = must(await server.from("semesters").select("id, starts_on, ends_on, is_active, term"));
  active = semesters.find((row) => row.is_active)!;
  past = semesters
    .filter((row) => row.ends_on < active.starts_on && row.term !== "antara")
    .sort((a, b) => b.starts_on.localeCompare(a.starts_on))[0]!;

  const code = `${TEST_CODE}Q${tag}`;
  const students = { assistant, rival, enrolled, modest, weak };
  const studentRows = Object.entries(students).map(([name, user], index) => ({
    id: (studentId[name] = randomUUID()),
    profile_id: user.profileId!,
    nim: `Q${tag}${index}`,
    study_program_id: id.program,
    advisor_id: id.colleague,
    entry_year: 2099,
  }));
  const results = { assistant: ["A", 90, 4], rival: ["A", 90, 4], modest: ["B", 72, 3], weak: ["C", 57, 2] } as const;
  const taken = Object.fromEntries(Object.keys(results).map((name) => [name, randomUUID()]));
  const isDemo = { is_demo: true };
  const steps = [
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
      server.from("courses").insert({
        id: id.course,
        study_program_id: id.program,
        code,
        name: { id: "Uji" },
        sks: 3,
        recommended_semester: 1,
      }),
    () =>
      server.from("lecturers").insert(
        [
          { id: id.teacher, profile_id: teacher.profileId! },
          { id: id.colleague, profile_id: colleague.profileId! },
        ].map((row, index) => ({ ...row, nidn: `Q${tag}${index}`, faculty_id: id.faculty })),
      ),
    () => server.from("students").insert(studentRows),
    () =>
      server
        .from("parent_links")
        .insert({ parent_profile_id: parent.profileId!, student_id: studentId.assistant!, relationship: "mother" }),
    () =>
      server
        .from("student_semesters")
        .insert(
          studentRows.map((row) => ({ student_id: row.id, semester_id: active.id, status: "active", ...isDemo })),
        ),
    () =>
      server.from("classes").insert(
        [
          { id: id.mine, lecturer_id: id.teacher, section: "X", semester_id: active.id, grades_published_at: null },
          { id: id.theirs, lecturer_id: id.colleague, section: "Y", semester_id: active.id, grades_published_at: null },
          {
            id: id.before,
            lecturer_id: id.teacher,
            section: "Z",
            semester_id: past.id,
            grades_published_at: at(-30 * DAY),
          },
        ].map((row) => ({ ...row, course_id: id.course, capacity: 30, ...isDemo })),
      ),
    () =>
      server.from("enrollments").insert([
        { id: randomUUID(), student_id: studentId.enrolled!, class_id: id.mine, ...isDemo },
        { id: randomUUID(), student_id: studentId.enrolled!, class_id: id.theirs, ...isDemo },
        ...Object.entries(taken).map(([name, enrollment]) => ({
          id: enrollment,
          student_id: studentId[name]!,
          class_id: id.before,
          ...isDemo,
        })),
      ]),
    () =>
      server.from("grades").insert(
        Object.entries(results).map(([name, [letter, score, points]]) => ({
          enrollment_id: taken[name]!,
          assignment_score: score,
          uts_score: score,
          uas_score: score,
          final_score: score,
          letter,
          points,
          ...isDemo,
        })),
      ),
    () =>
      server.from("class_sessions").insert(
        [
          { id: id.live, class_id: id.mine },
          { id: id.elsewhere, class_id: id.theirs },
        ].map((row) => ({
          ...row,
          number: 1,
          type: "lecture" as const,
          starts_at: at(-10 * MINUTE),
          ends_at: at(HOUR),
          mode: "onsite" as const,
          room: `Q${tag}${row.class_id.slice(0, 4)}`,
          ...isDemo,
        })),
      ),
    () =>
      server.from("assignments").insert(
        [
          { id: id.due, class_id: id.mine },
          { id: id.theirWork, class_id: id.theirs },
        ].map((row) => ({
          ...row,
          title: "Tugas uji",
          instructions: "",
          due_at: at(-HOUR),
          allow_late: false,
          ...isDemo,
        })),
      ),
    () =>
      server.from("submissions").insert(
        [
          { id: id.submission, assignment_id: id.due, student_id: studentId.enrolled! },
          { id: id.theirSubmission, assignment_id: id.theirWork, student_id: studentId.enrolled! },
        ].map((row) => ({ ...row, file_path: "seed/tugas-contoh.pdf", submitted_at: at(-2 * HOUR), ...isDemo })),
      ),
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(error.message);
  }
});

const messageOf = async (call: PromiseLike<{ error: { message: string } | null }>) =>
  (await call).error?.message ?? "ok";
type Vacancy = { vacancy?: string; classId?: string | null; unit?: string; places?: number; closes?: string };
const saveVacancy = (user: TestUser, { vacancy, classId = null, unit, places = 1, closes = at(HOUR) }: Vacancy) =>
  user.client.rpc("save_assistant_vacancy", {
    p_vacancy_id: vacancy ?? NONE,
    p_class_id: classId ?? NONE,
    p_unit: unit ?? NONE,
    p_location: unit ? "Gedung uji" : NONE,
    p_shifts: unit ? "Senin pagi" : NONE,
    p_description: "Membantu",
    p_places: places,
    p_closes_at: closes,
  });
const apply = (user: TestUser, vacancy: string, reason = "Alasan") =>
  user.client.rpc("apply_as_assistant", { p_vacancy_id: vacancy, p_reason: reason });
const review = (user: TestUser, application: string, isAccepted = true, note = "") =>
  user.client.rpc("review_assistant", { p_application_id: application, p_is_accepted: isAccepted, p_note: note });
const list = async (user: TestUser) => must(await user.client.rpc("assistant_list"));
const problemOf = async (user: TestUser, vacancy: string) =>
  must(await user.client.rpc("assistant_openings")).find((row) => row.vacancy_id === vacancy)?.problem;
const saveHours = (
  user: TestUser,
  application: string,
  change: { day?: string; hours?: number; entry?: string } = {},
) =>
  user.client.rpc("save_assistant_hours", {
    p_application_id: application,
    p_entry_id: change.entry ?? NONE,
    p_worked_on: change.day ?? jakartaDate(new Date()),
    p_hours: change.hours ?? 2,
    p_activity: "Menjaga presensi",
  });
const reviewHours = (user: TestUser, application: string, entries: string[], isConfirmed: boolean, note = "") =>
  user.client.rpc("review_assistant_hours", {
    p_application_id: application,
    p_entry_ids: entries,
    p_is_confirmed: isConfirmed,
    p_feedback: note,
  });
const assisting = async (user: TestUser) => must(await user.client.rpc("assisted_classes"));

let vacancy: string;
let position: string;

describe("the tables", () => {
  it("cannot be read or changed directly by anyone", async () => {
    const people = [assistant, teacher, admin, parent, { client: visitor() }];
    const calls = people.flatMap(({ client }) =>
      (["assistant_vacancies", "assistant_applications", "assistant_hours"] as const).flatMap((table) => [
        client.from(table).select("id"),
        client.from(table).delete().neq("id", randomUUID()),
      ]),
    );
    for (const { error } of await Promise.all(calls)) expect(error?.code).toBe(DENIED);
    const inside = await Promise.all([
      assistant.client.rpc("verify_assistant" as never, { p_code: "ABCDEFGHJKMN" } as never),
      visitor().rpc("assistant_list"),
      visitor().rpc("assistant_openings"),
    ]);
    for (const { error } of inside) expect(error?.code).toBe(DENIED);
  });
});

describe("a vacancy", () => {
  it("is opened by the lecturer of the class, or by an admin for a unit", async () => {
    for (const user of [assistant, colleague, admin, parent]) {
      expect(await messageOf(saveVacancy(user, { classId: id.mine }))).toBe("not_allowed");
    }
    for (const user of [assistant, teacher, parent]) {
      expect(await messageOf(saveVacancy(user, { unit: `${TEST_CODE}Unit` }))).toBe("not_allowed");
    }
    expect(await messageOf(saveVacancy(teacher, { classId: id.before }))).toBe("class_over");
    expect(await messageOf(saveVacancy(teacher, { classId: id.mine, places: 0 }))).toBe("invalid_places");
    expect(await messageOf(saveVacancy(teacher, { classId: id.mine, closes: at(-HOUR) }))).toBe("invalid_deadline");
    vacancy = must(await saveVacancy(teacher, { classId: id.mine }));
    expect(await messageOf(saveVacancy(teacher, { classId: id.mine }))).toBe("vacancy_exists");
    expect(await messageOf(saveVacancy(colleague, { vacancy, classId: id.mine }))).toBe("not_allowed");
  });

  it("tells each student which rule they do not meet, and refuses their application", async () => {
    expect(await problemOf(assistant, vacancy)).toBeNull();
    for (const [user, code] of [
      [enrolled, "takes_class"],
      [modest, "grade_too_low"],
      [weak, "grade_too_low"],
    ] as const) {
      expect(await problemOf(user, vacancy)).toBe(code);
      expect(await messageOf(apply(user, vacancy))).toBe(code);
    }
    expect(must(await parent.client.rpc("assistant_openings"))).toEqual([]);
    expect(await messageOf(apply(parent, vacancy))).toBe("not_allowed");
    // How many people compete is not for students.
    const shown = must(await assistant.client.rpc("assistant_openings")).find((row) => row.vacancy_id === vacancy)!;
    expect(shown.applicants).toBeNull();
  });

  it("does not fit someone whose own class is at the same time", async () => {
    const times = { weekday: 6, start_time: "10:00", end_time: "12:00", is_demo: true };
    const rows = must(
      await server
        .from("class_meetings")
        .insert([
          { ...times, class_id: id.mine, room: `Q${tag}1` },
          { ...times, class_id: id.theirs, room: `Q${tag}2`, start_time: "11:00", end_time: "13:00" },
        ])
        .select("id"),
    );
    const own = must(
      await server
        .from("enrollments")
        .insert({ student_id: studentId.rival!, class_id: id.theirs, is_demo: true })
        .select("id")
        .single(),
    );
    expect(await problemOf(rival, vacancy)).toBe("schedule_clash");
    await server.from("enrollments").delete().eq("id", own.id);
    await server
      .from("class_meetings")
      .delete()
      .in(
        "id",
        rows.map((row) => row.id),
      );
    expect(await problemOf(rival, vacancy)).toBeNull();
  });
});

describe("choosing", () => {
  it("gives the last place to one student, even at the same moment", async () => {
    const first = must(await apply(assistant, vacancy));
    const second = must(await apply(rival, vacancy));
    expect(await messageOf(apply(assistant, vacancy))).toBe("already_applied");
    // Nobody decides about themselves, and the admin waits for the lecturer.
    expect(await messageOf(review(assistant, first))).toBe("not_allowed");
    expect(await messageOf(review(colleague, first))).toBe("not_allowed");
    expect(await messageOf(review(admin, first))).toBe("lecturer_first");
    expect(await messageOf(review(teacher, first, false))).toBe("note_required");

    const answers = await Promise.all([first, second].map((application) => messageOf(review(teacher, application))));
    expect(answers.toSorted()).toEqual(["ok", "vacancy_full"]);
    const [winner, loser] = answers[0] === "ok" ? [first, second] : [second, first];
    // From here on the assistant is whoever got it.
    if (winner === second) {
      [assistant, rival] = [rival, assistant];
      [studentId.assistant, studentId.rival] = [studentId.rival!, studentId.assistant!];
    }
    position = winner;
    expect(await messageOf(review(admin, loser))).toBe("lecturer_first");
    expect(await assisting(assistant)).toEqual([]);
  });

  it("gives nobody two positions, also at the same moment", async () => {
    const units = await Promise.all(
      ["A", "B"].map(async (name) => must(await saveVacancy(admin, { unit: `${TEST_CODE}Unit ${name}` }))),
    );
    const waiting = await Promise.all(units.map(async (unit) => must(await apply(assistant, unit))));
    const answers = await Promise.all(
      [position, ...waiting].map((application) => messageOf(review(admin, application))),
    );
    // The others were withdrawn with the first one.
    expect(answers.filter((answer) => answer === "ok")).toHaveLength(1);
    for (const answer of answers) expect(["ok", "not_found", "has_position"]).toContain(answer);
    const rows = await list(assistant);
    expect(rows.map(({ status }) => status)).toEqual(["approved"]);

    // For the tests below the position has to be the one in the class.
    if (rows[0]!.application_id !== position) {
      must(await server.from("assistant_applications").delete().eq("student_id", studentId.assistant!).select("id"));
      position = must(await apply(assistant, vacancy));
      expect(await messageOf(review(teacher, position))).toBe("ok");
      expect(await messageOf(review(admin, position))).toBe("ok");
    }
    expect(await messageOf(apply(assistant, units[0]!))).toMatch(/^(has_position|already_applied)$/);
    const forced = await server.from("assistant_applications").insert({
      vacancy_id: units[0]!,
      student_id: studentId.assistant!,
      semester_id: active.id,
      reason: "Langsung",
      status: "approved",
      decided_at: at(0),
      code: "ABCDEFGHJKMN",
    });
    expect(forced.error?.code).toBe("23505");
    // The IPK of a unit is lower, but there is one.
    expect(await messageOf(apply(weak, units[1]!))).toBe("gpa_too_low_unit");
    const modestOne = must(await apply(modest, units[1]!));
    expect(await messageOf(modest.client.rpc("withdraw_assistant_application", { p_application_id: modestOne }))).toBe(
      "ok",
    );
    expect(await list(modest)).toEqual([]);
  });

  it("shows each application only to those who decide", async () => {
    expect((await list(teacher)).map((row) => row.application_id)).toContain(position);
    expect((await list(admin)).map((row) => row.application_id)).toContain(position);
    for (const user of [colleague, parent, modest]) expect(await list(user)).toEqual([]);
    expect(must(await parent.client.rpc("assistant_log"))).toEqual([]);
    expect(await assisting(assistant)).toEqual([id.mine]);
    for (const user of [rival, parent, teacher]) expect(await assisting(user)).toEqual([]);
  });
});

describe("an Asisten Dosen", () => {
  const material = (user: TestUser, session: string, isPublished: boolean, materialId = NONE) =>
    user.client.rpc("save_material", {
      p_material_id: materialId,
      p_session_id: session,
      p_title: "Draf asisten",
      p_url: "https://example.com/draf",
      p_upload_id: NONE,
      p_is_published: isPublished,
    });
  const score = (user: TestUser, submission: string, value = 80) =>
    user.client.rpc("review_submission", { p_submission_id: submission, p_score: value, p_feedback: "Baik" });

  it("opens the attendance of that class only, and never closes it", async () => {
    const open = (user: TestUser, session: string) => user.client.rpc("open_attendance", { p_session_id: session });
    expect(await messageOf(open(rival, id.live))).toBe("not_allowed");
    expect(await messageOf(open(assistant, id.elsewhere))).toBe("not_allowed");
    expect(await messageOf(open(assistant, id.live))).toBe("ok");
    const close = (user: TestUser) => user.client.rpc("close_attendance", { p_session_id: id.live });
    const correct = assistant.client.rpc("correct_attendance", {
      p_session_id: id.live,
      p_student_id: studentId.enrolled!,
      p_status: "present",
      p_reason: "Hadir",
    });
    expect(await messageOf(close(assistant))).toBe("not_allowed");
    expect(await messageOf(correct)).toBe("not_allowed");
    expect(await messageOf(close(teacher))).toBe("ok");
    expect(await messageOf(open(assistant, id.live))).toBe("closed_by_lecturer");
  });

  it("prepares materials as drafts, and cannot publish or delete those of the lecturer", async () => {
    expect(await messageOf(material(assistant, id.elsewhere, false))).toBe("not_allowed");
    expect(await messageOf(material(rival, id.live, false))).toBe("not_allowed");
    expect(await messageOf(material(assistant, id.live, true))).toBe("not_allowed");
    expect(await messageOf(material(assistant, id.live, false))).toBe("ok");
    const [draft] = must(
      await server.from("materials").select("id, is_published, prepared_by").eq("session_id", id.live),
    );
    expect(draft).toMatchObject({ is_published: false, prepared_by: studentId.assistant });
    expect(must(await enrolled.client.from("materials").select("id").eq("id", draft!.id))).toEqual([]);

    expect(await messageOf(material(teacher, id.live, true, draft!.id))).toBe("ok");
    expect(await messageOf(material(assistant, id.live, false, draft!.id))).toBe("not_allowed");
    const remove = (user: TestUser, target: string) => user.client.rpc("delete_material", { p_material_id: target });
    expect(await messageOf(remove(assistant, draft!.id))).toBe("not_allowed");
    expect(must(await enrolled.client.from("materials").select("id").eq("id", draft!.id))).toHaveLength(1);
  });

  it("drafts scores that only the lecturer can publish", async () => {
    expect(await messageOf(score(assistant, id.theirSubmission))).toBe("not_allowed");
    expect(await messageOf(score(rival, id.submission))).toBe("not_allowed");
    expect(await messageOf(score(assistant, id.submission))).toBe("ok");
    const publish = (user: TestUser) => user.client.rpc("publish_scores", { p_assignment_id: id.due });
    expect(await messageOf(publish(assistant))).toBe("not_allowed");
    const seen = () => enrolled.client.from("submission_reviews").select("score").eq("submission_id", id.submission);
    expect(must(await seen())).toEqual([]);

    expect(await messageOf(score(teacher, id.submission, 85))).toBe("ok");
    expect(await messageOf(score(assistant, id.submission, 100))).toBe("scored_by_lecturer");
    expect(await messageOf(publish(teacher))).toBe("ok");
    expect(await messageOf(score(assistant, id.submission, 100))).toBe("scored_by_lecturer");
    expect(must(await seen())).toEqual([{ score: 85 }]);
  });

  it("answers questions with a label, only in that class", async () => {
    const ask = (user: TestUser, classId: string) =>
      user.client.rpc("ask_question", { p_class_id: classId, p_title: "Judul", p_body: "Isi" });
    const question = must(await ask(enrolled, id.mine));
    const other = must(await ask(enrolled, id.theirs));
    const answer = (user: TestUser, target: string) =>
      user.client.rpc("answer_question", { p_question_id: target, p_body: "Jawaban" });
    expect(await messageOf(answer(assistant, question))).toBe("ok");
    expect(await messageOf(answer(assistant, other))).toBe("not_allowed");
    expect(await messageOf(answer(rival, question))).toBe("not_allowed");
    expect(await messageOf(ask(assistant, id.mine))).toBe("not_allowed");
    const thread = must(
      await enrolled.client.rpc("discussion_thread", { p_class_id: id.mine, p_question_id: question }),
    );
    expect(thread.map((row) => row.is_assistant)).toEqual([false, true]);
  });

  it("never reaches final grades, exams, leave letters, the journal, or the analytics", async () => {
    const enrollment = must(
      await server
        .from("enrollments")
        .select("id")
        .eq("class_id", id.mine)
        .eq("student_id", studentId.enrolled!)
        .single(),
    );
    const seeds = await Promise.all([
      server.from("grades").insert({ enrollment_id: enrollment.id, assignment_score: 80, is_demo: true }),
      server.from("leave_requests").insert({
        session_id: id.live,
        student_id: studentId.enrolled!,
        reason: "Sakit",
        file_path: "seed/surat-contoh.pdf",
        is_demo: true,
      }),
      server.from("session_journals").insert({ session_id: id.live, taught: "Pengantar", is_demo: true }),
      server
        .from("exam_seats")
        .insert({ session_id: id.live, student_id: studentId.enrolled!, seat_number: 1, is_demo: true }),
    ]);
    for (const { error } of seeds) expect(error).toBeNull();
    const { client } = assistant;
    const reads = await Promise.all([
      client.from("grades").select("id").eq("enrollment_id", enrollment.id),
      client.from("leave_requests").select("id").eq("session_id", id.live),
      client.from("session_journals").select("id").eq("session_id", id.live),
      client.from("exam_seats").select("id").eq("session_id", id.live),
      client.from("krs").select("id").eq("student_id", studentId.enrolled!),
      client.from("students").select("nim").eq("id", studentId.enrolled!),
      client.from("submissions").select("id").eq("id", id.theirSubmission),
    ]);
    for (const { data, error } of reads) {
      if (error) expect(error.code).toBe(DENIED);
      else expect(data).toEqual([]);
    }
    const writes = await Promise.all([
      messageOf(client.rpc("save_grades", { p_class_id: id.mine, p_scores: [] })),
      messageOf(client.rpc("publish_grades", { p_class_id: id.mine })),
      messageOf(client.rpc("class_analytics", { p_class_id: id.mine })),
      messageOf(client.rpc("save_journal", { p_session_id: id.live, p_taught: "X", p_note: "" })),
    ]);
    expect(writes).toEqual(["not_allowed", "not_allowed", "not_allowed", "not_allowed"]);
    // Names of the students, without their NIM.
    const people = must(await client.rpc("class_people", { p_class_id: id.mine }));
    expect(people.map((row) => row.nim)).toEqual([null]);
    // Being a helper opens nothing for the people around them.
    expect(must(await parent.client.from("class_sessions").select("id").eq("id", id.live))).toEqual([]);
  });
});

describe("the hours", () => {
  it("are written by the assistant, one entry a day, and confirmed by the lecturer", async () => {
    const today = jakartaDate(new Date());
    expect(await messageOf(saveHours(rival, position))).toBe("not_allowed");
    expect(await messageOf(saveHours(assistant, position, { hours: 1.2 }))).toBe("invalid_hours");
    expect(await messageOf(saveHours(assistant, position, { hours: 12.5 }))).toBe("invalid_hours");
    expect(await messageOf(saveHours(assistant, position, { day: addDays(today, 1) }))).toBe("invalid_date");
    expect(await messageOf(saveHours(assistant, position, { day: addDays(today, -1) }))).toBe("invalid_date");
    expect(await messageOf(saveHours(assistant, position))).toBe("ok");
    expect(await messageOf(saveHours(assistant, position))).toBe("entry_exists");

    const [entry] = must(await assistant.client.rpc("assistant_log"));
    const entries = [entry!.entry_id];
    expect(must(await teacher.client.rpc("assistant_log")).map((row) => row.entry_id)).toContain(entries[0]);
    expect(must(await colleague.client.rpc("assistant_log"))).toEqual([]);
    // A unit belongs to the admin, and a class to its lecturer.
    for (const user of [assistant, colleague, admin]) {
      expect(await messageOf(reviewHours(user, position, entries, true))).toBe("not_allowed");
    }
    expect(await messageOf(reviewHours(teacher, position, entries, false))).toBe("note_required");
    expect(await messageOf(reviewHours(teacher, position, entries, false, "Kurang jelas"))).toBe("ok");
    expect(await messageOf(saveHours(assistant, position, { entry: entries[0], hours: 3 }))).toBe("ok");
    expect(await messageOf(reviewHours(teacher, position, entries, true))).toBe("ok");
    expect(await messageOf(reviewHours(teacher, position, entries, true))).toBe("already_reviewed");
    expect(await messageOf(saveHours(assistant, position, { entry: entries[0] }))).toBe("already_reviewed");
    expect(await messageOf(assistant.client.rpc("delete_assistant_hours", { p_entry_id: entries[0]! }))).toBe(
      "already_reviewed",
    );
    expect((await list(assistant))[0]).toMatchObject({ confirmed_hours: 3, pending_entries: 0, is_finished: false });
  });
});

describe("the end of a position", () => {
  const certificates = (user: TestUser) =>
    user.client.rpc("assistant_certificates", { p_student_id: studentId.assistant! });
  const points = async () =>
    must(await server.rpc("activity_points" as never, { p_student_id: studentId.assistant! } as never)) as unknown;

  it("gives a certificate and points only once the semester is over", async () => {
    const { code } = must(await server.from("assistant_applications").select("code").eq("id", position).single()) as {
      code: string;
    };
    expect(must(await certificates(assistant))).toEqual([]);
    expect(must(await server.rpc("verify_assistant", { p_code: code }))).toEqual([]);
    const before = Number(await points());

    // The same position, as if it had been last semester.
    const move = (semester: string) =>
      Promise.all([
        server.from("assistant_vacancies").update({ semester_id: semester }).eq("id", vacancy).select("id"),
        server.from("assistant_applications").update({ semester_id: semester }).eq("id", position).select("id"),
      ]);
    for (const result of await move(past.id)) must(result);
    const [certificate] = must(await certificates(assistant));
    expect(certificate).toMatchObject({ application_id: position, hours: 3, ended_on: past.ends_on, code });
    expect(must(await server.rpc("verify_assistant", { p_code: code }))[0]).toMatchObject({
      full_name: "Test student",
      hours: 3,
    });
    expect(Number(await points())).toBe(before + 15);
    // The dosen wali and admins see the points, and the parent nothing.
    expect(must(await certificates(colleague))).toHaveLength(1);
    expect((await certificates(parent)).data ?? []).toEqual([]);
    expect((await certificates(rival)).data ?? []).toEqual([]);
    expect(await assisting(assistant)).toEqual([]);
    expect(await messageOf(saveHours(assistant, position))).toBe("not_running");
    for (const result of await move(active.id)) must(result);
  });

  it("closes the class at once when it is ended early", async () => {
    const end = (user: TestUser, note = "Berhenti") =>
      user.client.rpc("end_assistant", { p_application_id: position, p_note: note });
    expect(await messageOf(end(assistant))).toBe("not_allowed");
    expect(await messageOf(end(colleague))).toBe("not_allowed");
    expect(await messageOf(end(teacher, " "))).toBe("note_required");
    expect(await assisting(assistant)).toEqual([id.mine]);
    expect(await messageOf(end(teacher))).toBe("ok");
    expect(await assisting(assistant)).toEqual([]);
    const work = assistant.client.from("submissions").select("id").eq("id", id.submission);
    expect(must(await work)).toEqual([]);
    expect(await messageOf(end(admin))).toBe("not_running");
    // The place is free for the other one again.
    expect(await messageOf(review(teacher, (await list(rival))[0]!.application_id))).toBe("ok");
  });
});
