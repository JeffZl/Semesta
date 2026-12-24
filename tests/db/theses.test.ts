import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { defenseScore } from "@/lib/academic/thesis";

import { TEST_CODE } from "./cleanup";
import { createTestUser, must, server, visitor, type TestUser } from "./helpers";

const DENIED = "42501";
const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const at = (offset: number) => new Date(Date.now() + offset).toISOString();
const dayOf = (offset: number) => new Date(Date.now() + 7 * HOUR + offset * DAY).toISOString().slice(0, 10);
const tag = randomUUID().slice(0, 8);
const ROOM = `Ruang ${tag}`;
const NONE = null as unknown as string;
const TABLES = [
  "theses",
  "thesis_enrollments",
  "thesis_supervisors",
  "thesis_guidance_logs",
  "thesis_defenses",
  "thesis_scores",
] as const;

const ids = {
  faculty: randomUUID(),
  program: randomUUID(),
  first: randomUUID(),
  second: randomUUID(),
  thesis: randomUUID(),
  regular: randomUUID(),
  firstClass: randomUUID(),
  secondClass: randomUUID(),
  busyClass: randomUUID(),
  busySession: randomUUID(),
  freeSession: randomUUID(),
  coordinator: randomUUID(),
  supervisor: randomUUID(),
  secondSupervisor: randomUUID(),
  examiner: randomUUID(),
  secondExaminer: randomUUID(),
  stranger: randomUUID(),
  writer: randomUUID(),
  slow: randomUUID(),
  late: randomUUID(),
};
const LECTURERS = ["coordinator", "supervisor", "secondSupervisor", "examiner", "secondExaminer", "stranger"] as const;
const STUDENTS = ["writer", "slow", "late"] as const;
type Person = (typeof LECTURERS)[number] | (typeof STUDENTS)[number] | "parent" | "admin";
const people = {} as Record<Person, TestUser>;
/** 23 courses of 6 SKS. With the thesis that makes 144. */
const courses = Array.from({ length: 23 }, (_, index) => ({ id: randomUUID(), code: `${TEST_CODE}T${tag}${index}` }));
const pastClasses = courses.map((course) => ({ id: randomUUID(), course_id: course.id }));
/** Two hours, far from everything else. */
const slot = { start: at(3 * DAY), end: at(3 * DAY + 2 * HOUR) };

beforeAll(async () => {
  const roles = [
    ...LECTURERS.map((name) => [name, "lecturer"] as const),
    ...STUDENTS.map((name) => [name, "student"] as const),
    ["parent", "parent"] as const,
    ["admin", "admin"] as const,
  ];
  await Promise.all(
    roles.map(async ([name, role]) => {
      people[name] = await createTestUser(role);
    }),
  );

  const code = `${TEST_CODE}T${tag}`;
  const year = 2100 + Math.floor(Math.random() * 7000);
  const name = { id: "Uji" };
  const steps = [
    () => server.from("faculties").insert({ id: ids.faculty, code, name }),
    () =>
      server.from("study_programs").insert({
        id: ids.program,
        faculty_id: ids.faculty,
        code,
        name,
        degree: "S1",
        registration_fee: 1,
        fee_per_sks: 1,
      }),
    () =>
      server.from("semesters").insert(
        [
          { id: ids.first, term: "ganjil" as const, starts_on: "2100-01-04", ends_on: "2100-05-01" },
          { id: ids.second, term: "genap" as const, starts_on: "2100-07-05", ends_on: "2100-11-01" },
        ].map((row) => ({
          ...row,
          academic_year: `${year}/${year + 1}`,
          krs_opens_at: at(0),
          krs_closes_at: at(DAY),
          is_active: false,
        })),
      ),
    () =>
      server
        .from("courses")
        .insert(
          [
            { id: ids.thesis, code: `${code}X`, kind: "thesis" as const, is_required: true },
            { id: ids.regular, code: `${code}Y`, kind: "regular" as const, is_required: false },
            ...courses.map((row) => ({ ...row, kind: "regular" as const, is_required: true })),
          ].map((row) => ({ ...row, study_program_id: ids.program, name, sks: 6, recommended_semester: 1 })),
        ),
    () =>
      server.from("lecturers").insert(
        LECTURERS.map((key, index) => ({
          id: ids[key],
          profile_id: people[key].profileId!,
          nidn: `T${tag}${index}`,
          faculty_id: ids.faculty,
        })),
      ),
    () =>
      server.from("students").insert(
        STUDENTS.map((key, index) => ({
          id: ids[key],
          profile_id: people[key].profileId!,
          advisor_id: ids.coordinator,
          nim: `T${tag}${index}`,
          study_program_id: ids.program,
          entry_year: 2099,
        })),
      ),
    () =>
      server.from("classes").insert(
        [
          { id: ids.firstClass, course_id: ids.thesis, semester_id: ids.first, lecturer_id: ids.coordinator },
          { id: ids.secondClass, course_id: ids.thesis, semester_id: ids.second, lecturer_id: ids.coordinator },
          { id: ids.busyClass, course_id: ids.regular, semester_id: ids.first, lecturer_id: ids.examiner },
          ...pastClasses.map((row) => ({
            ...row,
            semester_id: ids.first,
            lecturer_id: ids.stranger,
            grades_published_at: at(-DAY),
          })),
        ].map((row) => ({ grades_published_at: null, ...row, section: "A", capacity: 30 })),
      ),
    // The examiner teaches while the sidang would be.
    () =>
      server.from("class_sessions").insert([
        {
          id: ids.busySession,
          class_id: ids.busyClass,
          number: 1,
          type: "lecture" as const,
          starts_at: at(5 * DAY),
          ends_at: at(5 * DAY + 2 * HOUR),
          room: `${ROOM} B`,
        },
        {
          id: ids.freeSession,
          class_id: ids.busyClass,
          number: 2,
          type: "lecture" as const,
          starts_at: at(9 * DAY),
          ends_at: at(9 * DAY + HOUR),
          room: `${ROOM} B`,
        },
      ]),
    () =>
      server.from("enrollments").insert([
        { student_id: ids.writer, class_id: ids.firstClass },
        { student_id: ids.slow, class_id: ids.firstClass },
      ]),
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(error.message);
  }
});

afterAll(async () => {
  await server
    .from("notifications")
    .delete()
    .in(
      "profile_id",
      Object.values(people).map(({ profileId }) => profileId!),
    );
});

const codeOf = async (answer: PromiseLike<{ error: { message: string } | null }>) =>
  (await answer).error?.message ?? null;
const notified = async (who: Person, key: string) =>
  must(
    await server
      .from("notifications")
      .select("params, href")
      .eq("profile_id", people[who].profileId!)
      .eq("message_key", key),
  );
const call = (who: Person) => people[who].client;
const thesisOf = async (student: (typeof STUDENTS)[number]) =>
  must(await server.from("theses").select().eq("student_id", ids[student]).single());

const submit = (who: Person, title = "Judul", abstract = "Abstrak", supervisor = ids.supervisor) =>
  call(who).rpc("submit_thesis", { p_title: title, p_abstract: abstract, p_preferred_supervisor_id: supervisor });
const review = (who: Person, id: string, supervisors: string[] | null, note = "") =>
  call(who).rpc("review_thesis", {
    p_thesis_id: id,
    p_is_approved: supervisors !== null,
    p_supervisor_ids: supervisors ?? [],
    p_note: note,
  });
const meet = (
  who: Person,
  id: string,
  day: string,
  change: { log?: string; notes?: string; supervisor?: string } = {},
) =>
  call(who).rpc("save_guidance", {
    p_thesis_id: id,
    p_log_id: change.log ?? NONE,
    p_supervisor_id: change.supervisor ?? ids.supervisor,
    p_met_on: day,
    p_notes: change.notes ?? "Membahas bab satu",
    p_upload_id: NONE,
  });
const confirm = (who: Person, log: string, isConfirmed: boolean, feedback = "") =>
  call(who).rpc("review_guidance", { p_log_id: log, p_is_confirmed: isConfirmed, p_feedback: feedback });
const seminar = (who: Person, id: string, isPassed: boolean, note = "") =>
  call(who).rpc("record_seminar", { p_thesis_id: id, p_is_passed: isPassed, p_note: note });
const register = (who: Person, id: string) => call(who).rpc("register_defense", { p_thesis_id: id });
const plan = (
  who: Person,
  id: string,
  change: { start?: string; end?: string; room?: string | null; url?: string | null; examiners?: string[] } = {},
) =>
  call(who).rpc("schedule_defense", {
    p_thesis_id: id,
    p_starts_at: change.start ?? slot.start,
    p_ends_at: change.end ?? slot.end,
    p_room: change.room === undefined ? ROOM : change.room!,
    p_meeting_url: change.url ?? NONE,
    p_examiner_ids: change.examiners ?? [ids.examiner, ids.secondExaminer],
  });
const score = (who: Person, defense: string, value: number) =>
  call(who).rpc("record_defense_score", { p_defense_id: defense, p_score: value });
const decide = (who: Person, defense: string, result: "failed" | "passed" | "revisions", notes = "") =>
  call(who).rpc("decide_defense", { p_defense_id: defense, p_result: result, p_revision_notes: notes });
const publish = (who: Person, id: string) => call(who).rpc("publish_thesis_grade", { p_thesis_id: id });
/** An uploaded file that the server has looked at. */
const upload = async (who: Person, id: string, extension = "pdf") => {
  const started = must(
    await call(who).rpc("start_upload", { p_bucket: "theses", p_target_id: id, p_extension: extension }),
  );
  await server.rpc("confirm_upload", { p_upload_id: started[0]!.upload_id });
  return started[0]!.upload_id;
};
const finalFile = (who: Person, id: string, uploadId: string) =>
  call(who).rpc("submit_final_file", { p_thesis_id: id, p_upload_id: uploadId });
/** Makes a planned sidang one that has started. */
const start = (defense: string) =>
  server
    .from("thesis_defenses")
    .update({ starts_at: at(-HOUR), ends_at: at(HOUR) })
    .eq("id", defense);

describe("from the title to the grade", () => {
  let id: string;

  it("takes a title only from a student who has the thesis in this semester", async () => {
    expect(await codeOf(submit("late"))).toBe("not_registered");
    expect(await codeOf(submit("supervisor"))).toBe("not_allowed");
    expect(await codeOf(submit("writer", " "))).toBe("title_required");
    expect(await codeOf(submit("writer", "Judul", " "))).toBe("abstract_required");
    expect(await codeOf(submit("writer", "Judul", "Abstrak", randomUUID()))).toBe("supervisor_required");
    id = must(await submit("writer"));
    expect(await thesisOf("writer")).toMatchObject({ id, status: "submitted", is_demo: false });
    expect(await notified("coordinator", "thesis_submitted")).toHaveLength(1);
  });

  it("lets only the coordinator return it with a note, or approve it with one or two supervisors", async () => {
    for (const who of ["writer", "supervisor", "stranger", "admin"] as const) {
      expect(await codeOf(review(who, id, [ids.supervisor])), who).toBe("not_allowed");
    }
    expect(await codeOf(review("coordinator", id, null))).toBe("note_required");
    expect(await codeOf(review("coordinator", id, null, "Terlalu umum"))).toBeNull();
    expect(await thesisOf("writer")).toMatchObject({ status: "returned", note: "Terlalu umum" });
    expect(await codeOf(review("coordinator", id, [ids.supervisor]))).toBe("wrong_step");

    expect((await submit("writer", "Judul baru")).data).toBe(id);
    expect(await thesisOf("writer")).toMatchObject({ status: "submitted", title: "Judul baru", note: null });
    const three = [ids.supervisor, ids.secondSupervisor, ids.examiner];
    for (const wrong of [[], three, [ids.supervisor, ids.supervisor], [randomUUID()]]) {
      expect(await codeOf(review("coordinator", id, wrong))).toBe("supervisor_required");
    }
    expect(await codeOf(review("coordinator", id, [ids.supervisor, ids.secondSupervisor]))).toBeNull();
    expect(await notified("writer", "thesis_approved")).toHaveLength(1);
    expect(await notified("supervisor", "thesis_supervisor")).toHaveLength(1);
    expect(await codeOf(submit("writer", "Judul lain"))).toBe("wrong_step");
  });

  it("does not let anyone skip a step", async () => {
    expect(await codeOf(register("writer", id))).toBe("seminar_missing");
    expect(await codeOf(plan("admin", id))).toBe("wrong_step");
    expect(await codeOf(call("supervisor").rpc("confirm_revisions", { p_thesis_id: id }))).toBe("wrong_step");
    expect(await codeOf(finalFile("writer", id, await upload("writer", id)))).toBe("wrong_step");
    expect(await codeOf(publish("coordinator", id))).toBe("wrong_step");
  });

  it("keeps the log of meetings honest", async () => {
    await server
      .from("theses")
      .update({ created_at: at(-60 * DAY) })
      .eq("id", id);
    expect(await codeOf(meet("writer", id, dayOf(1)))).toBe("invalid_date");
    expect(await codeOf(meet("writer", id, dayOf(-90)))).toBe("invalid_date");
    expect(await codeOf(meet("writer", id, dayOf(0), { notes: " " }))).toBe("notes_required");
    expect(await codeOf(meet("writer", id, dayOf(0), { supervisor: ids.examiner }))).toBe("supervisor_required");
    for (const who of ["slow", "supervisor"] as const) {
      expect(await codeOf(meet(who, id, dayOf(0)))).toBe("not_allowed");
    }
    expect(await codeOf(meet("writer", id, dayOf(0)))).toBeNull();
    expect(await codeOf(meet("writer", id, dayOf(0)))).toBe("meeting_exists");
    const log = must(await server.from("thesis_guidance_logs").select("id").eq("thesis_id", id).single()).id;

    for (const who of ["writer", "secondSupervisor", "coordinator"] as const) {
      expect(await codeOf(confirm(who, log, true)), who).toBe("not_allowed");
    }
    expect(await codeOf(confirm("supervisor", log, false))).toBe("note_required");
    expect(await codeOf(confirm("supervisor", log, false, "Tulis hasilnya"))).toBeNull();
    expect(await codeOf(meet("writer", id, dayOf(0), { log, notes: "Hasil: bab satu selesai" }))).toBeNull();
    expect(await codeOf(confirm("supervisor", log, true))).toBeNull();
    expect(await codeOf(confirm("supervisor", log, false, "Berubah pikiran"))).toBe("already_reviewed");
    expect(await codeOf(meet("writer", id, dayOf(0), { log }))).toBe("already_reviewed");
  });

  it("needs a passed seminar, 8 confirmed meetings, and every supervisor before the sidang", async () => {
    expect(await codeOf(seminar("supervisor", id, true))).toBe("not_allowed");
    expect(await codeOf(seminar("coordinator", id, false))).toBe("note_required");
    expect(await codeOf(seminar("coordinator", id, false, "Perjelas metode"))).toBeNull();
    expect(await codeOf(register("writer", id))).toBe("seminar_missing");
    expect(await codeOf(seminar("coordinator", id, true))).toBeNull();
    expect(await codeOf(seminar("coordinator", id, false, "Lagi"))).toBe("already_reviewed");

    // Seven confirmed, and one that still waits.
    const more = [1, 2, 3, 4, 5, 6, 7].map((day) => ({
      thesis_id: id,
      supervisor_id: ids.secondSupervisor,
      met_on: dayOf(-day),
      notes: "Bimbingan",
      status: day === 7 ? ("pending" as const) : ("confirmed" as const),
    }));
    must(await server.from("thesis_guidance_logs").insert(more).select("id"));
    expect(await codeOf(register("writer", id))).toBe("meetings_missing");
    await server.from("thesis_guidance_logs").update({ status: "confirmed" }).eq("thesis_id", id);
    expect(await codeOf(register("writer", id))).toBe("approval_missing");

    const approve = (who: Person) => codeOf(call(who).rpc("approve_defense", { p_thesis_id: id }));
    expect(await approve("examiner")).toBe("not_allowed");
    expect(await approve("supervisor")).toBeNull();
    expect(await codeOf(register("writer", id))).toBe("approval_missing");
    expect(await approve("secondSupervisor")).toBeNull();
    expect(await codeOf(register("slow", id))).toBe("not_allowed");
    expect(await codeOf(register("writer", id))).toBeNull();
    expect((await thesisOf("writer")).status).toBe("defense");
  });

  it("plans a sidang only when the panel, the student, and the room are free", async () => {
    for (const who of ["writer", "coordinator", "supervisor"] as const) {
      expect(await codeOf(plan(who, id)), who).toBe("not_allowed");
    }
    expect(await codeOf(plan("admin", id, { start: at(-HOUR) }))).toBe("invalid_time");
    expect(await codeOf(plan("admin", id, { room: null }))).toBe("room_required");
    expect(await codeOf(plan("admin", id, { room: null, url: "http://example.com" }))).toBe("meeting_url_required");
    expect(await codeOf(plan("admin", id, { examiners: [ids.examiner, ids.examiner] }))).toBe("examiners_required");
    expect(await codeOf(plan("admin", id, { examiners: [ids.examiner, ids.supervisor] }))).toBe(
      "examiner_is_supervisor",
    );

    // The examiner teaches in that hour. The error says who it is.
    const during = { start: at(5 * DAY + HOUR), end: at(5 * DAY + 3 * HOUR) };
    const { error } = await plan("admin", id, during);
    expect([error?.message, error?.details]).toEqual(["lecturer_busy", ids.examiner]);
    const others = [ids.secondExaminer, ids.stranger];
    expect(await codeOf(plan("admin", id, { ...during, room: `${ROOM} b`, examiners: others }))).toBe("room_busy");

    must(await plan("admin", id));
    for (const who of ["writer", "supervisor", "examiner"] as const) {
      expect(await notified(who, "defense_scheduled"), who).toHaveLength(1);
    }
  });

  it("does not let a class move onto the sidang", async () => {
    const move = (startsAt: string, room: string) =>
      call("examiner").rpc("reschedule_session", {
        p_session_id: ids.freeSession,
        p_starts_at: startsAt,
        p_ends_at: new Date(Date.parse(startsAt) + HOUR).toISOString(),
        p_mode: "onsite",
        p_room: room,
        p_meeting_url: NONE,
        p_reason: "Uji",
      });
    expect(await codeOf(move(slot.start, `${ROOM} C`))).toBe("lecturer_busy");
    expect(await codeOf(move(at(10 * DAY), `${ROOM} C`))).toBeNull();
  });

  it("fails below C, and then needs another sidang with the same rules", async () => {
    const first = must(await server.from("thesis_defenses").select("id, attempt").eq("thesis_id", id).single());
    expect(await codeOf(score("supervisor", first.id, 60))).toBe("defense_not_started");
    await start(first.id);
    for (const who of ["writer", "stranger", "coordinator", "admin"] as const) {
      expect(await codeOf(score(who, first.id, 60)), who).toBe("not_allowed");
    }
    expect(await codeOf(score("examiner", first.id, 101))).toBe("invalid_score");
    expect(await codeOf(score("supervisor", first.id, 60))).toBeNull();
    expect(await codeOf(plan("admin", id, { start: at(4 * DAY), end: at(4 * DAY + HOUR) }))).toBe("scores_exist");
    expect(await codeOf(decide("supervisor", first.id, "failed"))).toBe("scores_missing");
    expect(await codeOf(score("secondSupervisor", first.id, 60))).toBeNull();
    expect(await codeOf(score("examiner", first.id, 50))).toBeNull();
    // 24 + 15 + 15.9 = 54.9
    expect(await codeOf(score("secondExaminer", first.id, 53))).toBeNull();
    expect(await codeOf(decide("examiner", first.id, "failed"))).toBe("not_allowed");
    expect(await codeOf(decide("supervisor", first.id, "passed"))).toBe("result_mismatch");
    expect(await codeOf(decide("supervisor", first.id, "failed"))).toBeNull();
    expect(await codeOf(score("examiner", first.id, 90))).toBe("already_reviewed");
    expect(await thesisOf("writer")).toMatchObject({ id, status: "defense" });
    expect(await codeOf(finalFile("writer", id, await upload("writer", id)))).toBe("wrong_step");

    must(await plan("admin", id));
    const attempts = must(
      await server.from("thesis_defenses").select("attempt, result").eq("thesis_id", id).order("attempt"),
    );
    expect(attempts).toEqual([
      { attempt: 1, result: "failed" },
      { attempt: 2, result: null },
    ]);
  });

  it("refuses an examiner who is on another sidang at that time", async () => {
    const other = must(
      await server
        .from("theses")
        .insert({
          student_id: ids.late,
          title: "Lain",
          abstract: "Lain",
          preferred_supervisor_id: ids.stranger,
          status: "defense",
        })
        .select("id")
        .single(),
    ).id;
    await server.from("thesis_supervisors").insert({ thesis_id: other, lecturer_id: ids.stranger });
    const examiners = [ids.examiner, ids.coordinator];
    const overlapping = { start: at(3 * DAY + HOUR), end: at(3 * DAY + 3 * HOUR), examiners };
    const { error } = await plan("admin", other, { ...overlapping, room: `${ROOM} D` });
    expect([error?.message, error?.details]).toEqual(["lecturer_busy", ids.examiner]);
    // Right after it is fine.
    const after = { start: slot.end, end: at(3 * DAY + 3 * HOUR), examiners };
    expect(await codeOf(plan("admin", other, after))).toBeNull();
  });

  it("lets the panel pass it with revisions, and hides the scores until the grade is published", async () => {
    const { id: second } = must(
      await server.from("thesis_defenses").select("id").eq("thesis_id", id).eq("attempt", 2).single(),
    );
    await start(second);
    const scores = { supervisor: 85.5, secondSupervisor: 80, examiner: 78.25, secondExaminer: 81 };
    for (const [who, value] of Object.entries(scores)) {
      expect(await codeOf(score(who as Person, second, value))).toBeNull();
    }
    expect(await codeOf(decide("supervisor", second, "failed"))).toBe("result_mismatch");
    expect(await codeOf(decide("supervisor", second, "revisions"))).toBe("note_required");
    expect(await codeOf(decide("supervisor", second, "revisions", "Rapikan pustaka"))).toBeNull();

    const seen = async (who: Person) =>
      must(await call(who).from("thesis_scores").select("score").eq("defense_id", second)).length;
    expect(
      await Promise.all((["writer", "supervisor", "examiner", "coordinator", "admin"] as const).map(seen)),
    ).toEqual([0, 4, 4, 4, 4]);

    expect(await codeOf(finalFile("writer", id, await upload("writer", id)))).toBe("wrong_step");
    expect(await codeOf(call("examiner").rpc("confirm_revisions", { p_thesis_id: id }))).toBe("not_allowed");
    expect(await codeOf(call("supervisor").rpc("confirm_revisions", { p_thesis_id: id }))).toBeNull();
    expect(await codeOf(publish("coordinator", id))).toBe("final_missing");
    expect(await codeOf(finalFile("writer", id, await upload("writer", id, "docx")))).toBe("file_type");
    expect((await finalFile("writer", id, await upload("writer", id))).data).toBeNull();
    const replaced = await finalFile("writer", id, await upload("writer", id));
    expect(replaced.data).toContain(id);

    expect(await codeOf(publish("supervisor", id))).toBe("not_allowed");
    expect(await codeOf(publish("coordinator", id))).toBeNull();
    expect(await codeOf(publish("coordinator", id))).toBe("wrong_step");
    const total = defenseScore([scores.supervisor, scores.secondSupervisor], [scores.examiner, scores.secondExaminer]);
    const grade = must(
      await call("writer")
        .from("grades")
        .select("final_score, letter, enrollments!inner(class_id)")
        .eq("enrollments.class_id", ids.firstClass)
        .single(),
    );
    expect([Number(grade.final_score), grade.letter]).toEqual([total, "A-"]);
    expect(await seen("writer")).toBe(4);
    expect(await notified("writer", "thesis_graded")).toMatchObject([{ params: { letter: "A-" } }]);
  });

  it("calculates the score like the app does", async () => {
    const { id: defense } = must(
      await server.from("thesis_defenses").select("id").eq("thesis_id", id).eq("attempt", 1).single(),
    );
    const cases = [
      [80.01, 80.02, 80, 80],
      [55.55, 54.44, 55.01, 54.99],
      [99.99, 100, 0, 33.33],
    ] as const;
    const panel = [ids.supervisor, ids.secondSupervisor, ids.examiner, ids.secondExaminer];
    for (const values of cases) {
      for (const [index, value] of values.entries()) {
        await server
          .from("thesis_scores")
          .update({ score: value })
          .eq("defense_id", defense)
          .eq("lecturer_id", panel[index]!);
      }
      const found = must(await server.rpc("defense_score", { p_defense_id: defense }));
      expect(Number(found)).toBe(defenseScore([values[0], values[1]], [values[2], values[3]]));
    }
  });
});

describe("a thesis that takes two semesters", () => {
  let activeBefore: string | undefined;
  let id: string;

  beforeAll(async () => {
    id = must(await submit("slow"));
    expect(await codeOf(review("coordinator", id, [ids.supervisor]))).toBeNull();
    await server
      .from("theses")
      .update({ created_at: at(-60 * DAY) })
      .eq("id", id);
    activeBefore = must(await server.from("semesters").select("id").eq("is_active", true))[0]?.id;
    if (activeBefore) await server.from("semesters").update({ is_active: false }).eq("id", activeBefore);
    await server.from("semesters").update({ is_active: true }).eq("id", ids.second);
  });
  afterAll(async () => {
    await server.from("semesters").update({ is_active: false }).eq("id", ids.second);
    if (activeBefore) await server.from("semesters").update({ is_active: true }).eq("id", activeBefore);
  });

  it("waits until the student takes it again, and then continues the same thesis", async () => {
    expect(await codeOf(meet("slow", id, dayOf(0)))).toBe("not_registered");
    expect((await call("slow").rpc("thesis_overview")).data).toMatchObject([{ is_registered: false, semesters: 1 }]);

    // What an approved KRS does.
    must(await server.from("enrollments").insert({ student_id: ids.slow, class_id: ids.secondClass }).select("id"));
    expect((await call("slow").rpc("thesis_overview")).data).toMatchObject([
      { id, is_registered: true, semesters: 2, status: "guidance" },
    ]);
    expect(await codeOf(meet("slow", id, dayOf(0)))).toBeNull();
    expect(await codeOf(submit("slow", "Judul kedua"))).toBe("wrong_step");
  });

  it("shows the first semester as in progress, and grades only the last one", async () => {
    const inProgress = () => call("slow").rpc("thesis_in_progress", { p_student_id: ids.slow });
    const record = () => call("slow").rpc("student_record", { p_student_id: ids.slow });
    expect(must(await inProgress()).map((row) => row.semester_id)).toEqual([ids.first]);
    expect((await record()).data).toEqual([]);

    // Straight to the end. The steps in between have their own tests.
    const { id: defense } = must(
      await server
        .from("thesis_defenses")
        .insert({
          thesis_id: id,
          attempt: 1,
          starts_at: at(-DAY),
          ends_at: at(-DAY + HOUR),
          room: ROOM,
          result: "passed",
        })
        .select("id")
        .single(),
    );
    await server.from("thesis_scores").insert([
      { defense_id: defense, lecturer_id: ids.supervisor, role: "supervisor", score: 90 },
      { defense_id: defense, lecturer_id: ids.examiner, role: "examiner", score: 90 },
      { defense_id: defense, lecturer_id: ids.secondExaminer, role: "examiner", score: 90 },
    ]);
    await server.from("theses").update({ status: "final", final_file_path: "seed/uji.pdf" }).eq("id", id);
    expect(await codeOf(publish("coordinator", id))).toBeNull();
    expect((await record()).data).toMatchObject([{ semester_id: ids.second, letter: "A" }]);
    expect(must(await inProgress()).map((row) => row.semester_id)).toEqual([ids.first]);
  });
});

describe("access", () => {
  it("gives nobody else a single row, and nobody direct writes", async () => {
    const thesis = await thesisOf("writer");
    for (const table of TABLES) {
      expect(must(await call("parent").from(table).select("id")), table).toEqual([]);
      const { error } = await visitor().from(table).select("id");
      expect(error?.code, table).toBe(DENIED);
      const erased = await call("writer").from(table).delete().eq("id", thesis.id);
      expect(erased.error?.code, table).toBe(DENIED);
    }
    // This lecturer supervises only the third thesis.
    expect(must(await call("stranger").from("theses").select("student_id"))).toEqual([{ student_id: ids.late }]);
    const slowOnly = must(await call("slow").from("theses").select("student_id"));
    expect(slowOnly).toEqual([{ student_id: ids.slow }]);
    const forged = await call("writer").from("theses").update({ status: "finished" }).eq("id", thesis.id);
    expect(forged.error?.code).toBe(DENIED);
  });

  it("shows each lecturer their own duties", async () => {
    const { id } = await thesisOf("writer");
    const duties = async (who: Person) => {
      const rows = must(await call(who).rpc("thesis_overview", { p_thesis_id: id }));
      return rows.map((row) => [row.is_coordinator, row.is_supervisor, row.is_examiner]);
    };
    expect(await duties("coordinator")).toEqual([[true, false, false]]);
    expect(await duties("secondSupervisor")).toEqual([[false, true, false]]);
    expect(await duties("examiner")).toEqual([[false, false, true]]);
    expect(await duties("stranger")).toEqual([]);
    expect(await duties("slow")).toEqual([]);
    expect(await duties("parent")).toEqual([]);
  });

  it("keeps the internal functions on the server", async () => {
    const { id } = await thesisOf("writer");
    const internal = [
      call("writer").rpc("graduation_facts", { p_student_id: ids.writer }),
      call("writer").rpc("notify_thesis", { p_thesis_id: id, p_message_key: "x", p_params: {}, p_to: ["student"] }),
      call("writer").rpc("defense_score", { p_defense_id: id }),
      call("writer").rpc("lock_thesis", { p_thesis_id: id, p_duty: "student", p_steps: ["final"] }),
      visitor().rpc("thesis_overview"),
      visitor().rpc("confirm_graduation", { p_student_id: ids.writer }),
    ];
    for (const { error } of await Promise.all(internal)) expect(error?.code).toBe(DENIED);
  });
});

describe("graduation", () => {
  const progress = (who: Person) => call(who).rpc("graduation_progress", { p_student_id: ids.writer });
  const graduate = (who: Person) => codeOf(call(who).rpc("confirm_graduation", { p_student_id: ids.writer }));

  it("shows the student, their advisor, and admins what is missing", async () => {
    for (const who of ["writer", "coordinator", "admin"] as const) {
      const [row] = must(await progress(who));
      expect(row, who).toMatchObject({ status: "active", passed_sks: 6, thesis: "finished" });
      expect(row!.missing, who).toHaveLength(courses.length);
    }
    for (const who of ["slow", "supervisor", "parent"] as const)
      expect(await codeOf(progress(who))).toBe("not_allowed");
    expect(await codeOf(call("coordinator").rpc("graduation_candidates"))).toBe("not_allowed");
    const candidates = must(await call("admin").rpc("graduation_candidates")).map((row) => row.student_id);
    expect(candidates).toEqual(expect.arrayContaining([ids.writer, ids.slow, ids.late]));
  });

  it("is confirmed by an admin only when every requirement is met", async () => {
    expect(await graduate("coordinator")).toBe("not_allowed");
    expect(await graduate("admin")).toBe("not_ready");

    const enrolled = pastClasses.map((row) => ({ id: randomUUID(), student_id: ids.writer, class_id: row.id }));
    must(await server.from("enrollments").insert(enrolled).select("id"));
    const graded = enrolled.map((row, index) => ({
      enrollment_id: row.id,
      final_score: 60,
      letter: index === 0 ? "D" : "C+",
      points: index === 0 ? 1 : 2.3,
    }));
    must(await server.from("grades").insert(graded).select("id"));
    // One required course is failed.
    expect(must(await progress("writer"))[0]).toMatchObject({ passed_sks: 138, missing: [{ code: courses[0]!.code }] });
    expect(await graduate("admin")).toBe("not_ready");

    await server.from("grades").update({ letter: "C", points: 2 }).eq("enrollment_id", enrolled[0]!.id);
    expect(must(await progress("writer"))[0]).toMatchObject({ passed_sks: 144, missing: [] });
    expect(await graduate("admin")).toBeNull();
    expect(await graduate("admin")).toBe("not_allowed");
    expect(must(await server.from("students").select("status").eq("id", ids.writer).single()).status).toBe("graduated");
    expect(await notified("writer", "graduated")).toHaveLength(1);
    const logged = must(await server.from("audit_logs").select("action").eq("entity_id", ids.writer));
    expect(logged).toEqual([{ action: "graduated" }]);
  });
});
