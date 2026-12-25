import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { internshipScore } from "@/lib/academic/internship";

import { TEST_CODE } from "./cleanup";
import { createTestUser, must, server, visitor, type TestUser } from "./helpers";

const DENIED = "42501";
const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const at = (offset: number) => new Date(Date.now() + offset).toISOString();
const dayOf = (offset: number) => new Date(Date.now() + 7 * HOUR + offset * DAY).toISOString().slice(0, 10);
const tag = randomUUID().slice(0, 8);
const NONE = null as unknown as string;

const ids = {
  faculty: randomUUID(),
  program: randomUUID(),
  past: randomUUID(),
  first: randomUUID(),
  second: randomUUID(),
  internship: randomUUID(),
  community: randomUUID(),
  firstClass: randomUUID(),
  secondClass: randomUUID(),
  communityClass: randomUUID(),
  coordinator: randomUUID(),
  supervisor: randomUUID(),
  advisor: randomUUID(),
  stranger: randomUUID(),
  writer: randomUUID(),
  slow: randomUUID(),
  near: randomUUID(),
};
const enrollment = { writer: randomUUID(), slow: randomUUID(), slowAgain: randomUUID() };
const LECTURERS = ["coordinator", "supervisor", "advisor", "stranger"] as const;
const STUDENTS = ["writer", "slow", "near"] as const;
type Person = (typeof LECTURERS)[number] | (typeof STUDENTS)[number] | "parent" | "admin";
const people = {} as Record<Person, TestUser>;
/** 13 passed courses make 78 SKS, and the small one adds what a test needs. The last one is failed. */
const courses = Array.from({ length: 18 }, () => ({ id: randomUUID(), classId: randomUUID() }));
const small = courses[16]!;
const failed = courses[17]!;
let activeBefore: string | undefined;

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
  activeBefore = must(await server.from("semesters").select("id").eq("is_active", true))[0]?.id;
  if (activeBefore) await server.from("semesters").update({ is_active: false }).eq("id", activeBefore);

  const code = `${TEST_CODE}I${tag}`;
  const year = 2100 + Math.floor(Math.random() * 7000);
  const name = { id: "Uji" };
  const semester = { krs_opens_at: at(-HOUR), krs_closes_at: at(DAY), is_active: false };
  const [now, before] = [`${year}/${year + 1}`, `${year - 1}/${year}`];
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
      server.from("semesters").insert([
        {
          ...semester,
          id: ids.past,
          academic_year: before,
          term: "genap",
          starts_on: "2099-07-05",
          ends_on: "2099-11-01",
        },
        {
          ...semester,
          id: ids.first,
          academic_year: now,
          term: "ganjil",
          starts_on: "2100-01-04",
          ends_on: "2100-05-01",
          is_active: true,
        },
        {
          ...semester,
          id: ids.second,
          academic_year: now,
          term: "genap",
          starts_on: "2100-07-05",
          ends_on: "2100-11-01",
        },
      ]),
    () =>
      server.from("courses").insert(
        [
          { id: ids.internship, kind: "internship" as const, sks: 3 },
          { id: ids.community, kind: "community" as const, sks: 2 },
          ...courses.map(({ id }) => ({ id, kind: "regular" as const, sks: 6 })),
        ].map((row, index) => ({
          ...row,
          code: `${code}${index}`,
          study_program_id: ids.program,
          name,
          recommended_semester: 1,
          is_required: true,
        })),
      ),
    () =>
      server.from("lecturers").insert(
        LECTURERS.map((key, index) => ({
          id: ids[key],
          profile_id: people[key].profileId!,
          nidn: `I${tag}${index}`,
          faculty_id: ids.faculty,
        })),
      ),
    () =>
      server.from("students").insert(
        STUDENTS.map((key, index) => ({
          id: ids[key],
          profile_id: people[key].profileId!,
          advisor_id: ids.advisor,
          nim: `I${tag}${index}`,
          study_program_id: ids.program,
          entry_year: 2099,
        })),
      ),
    () =>
      server.from("parent_links").insert({
        parent_profile_id: people.parent.profileId!,
        student_id: ids.writer,
        relationship: "guardian",
      }),
    () =>
      server.from("classes").insert(
        [
          { id: ids.firstClass, course_id: ids.internship, semester_id: ids.first, lecturer_id: ids.coordinator },
          { id: ids.secondClass, course_id: ids.internship, semester_id: ids.second, lecturer_id: ids.coordinator },
          { id: ids.communityClass, course_id: ids.community, semester_id: ids.first, lecturer_id: ids.coordinator },
          ...courses.map((row) => ({
            id: row.classId,
            course_id: row.id,
            semester_id: ids.past,
            lecturer_id: ids.stranger,
            grades_published_at: at(-DAY),
          })),
        ].map((row) => ({ grades_published_at: null, ...row, section: "A", capacity: 30 })),
      ),
    () =>
      server.from("enrollments").insert([
        { id: enrollment.writer, student_id: ids.writer, class_id: ids.firstClass },
        { id: enrollment.slow, student_id: ids.slow, class_id: ids.firstClass },
      ]),
    // Without the registration fee nobody can submit a KRS.
    () =>
      server.from("bills").insert({
        student_id: ids.near,
        semester_id: ids.first,
        kind: "registration",
        due_at: at(HOUR),
        paid_at: at(-HOUR),
      }),
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(error.message);
  }
});

afterAll(async () => {
  await server.from("semesters").update({ is_active: false }).in("id", [ids.first, ids.second]);
  if (activeBefore) await server.from("semesters").update({ is_active: true }).eq("id", activeBefore);
});

const codeOf = async (answer: PromiseLike<{ error: { message: string } | null }>) =>
  (await answer).error?.message ?? null;
const call = (who: Person) => people[who].client;
const notified = async (who: Person, key: string) =>
  must(
    await server
      .from("notifications")
      .select("params, href")
      .eq("profile_id", people[who].profileId!)
      .eq("message_key", key),
  );
const internshipOf = async (student: (typeof STUDENTS)[number]) =>
  must(await server.from("internships").select().eq("student_id", ids[student]).single());

type Place = { place?: string; location?: string; plan?: string; mentor?: string; from?: string; until?: string };
const propose = (who: Person, enrollmentId: string, change: Place = {}) =>
  call(who).rpc("submit_internship", {
    p_enrollment_id: enrollmentId,
    p_place: change.place ?? "Kantor Uji",
    p_location: change.location ?? "Bandung",
    p_plan: change.plan ?? "Membuat aplikasi",
    p_mentor_name: change.mentor ?? "Budi",
    p_starts_on: change.from ?? dayOf(-20),
    p_ends_on: change.until ?? dayOf(40),
  });
const review = (who: Person, id: string, supervisor: string | null, note = "") =>
  call(who).rpc("review_internship", {
    p_internship_id: id,
    p_is_approved: supervisor !== null,
    p_supervisor_id: supervisor ?? NONE,
    p_note: note,
  });
const write = (who: Person, id: string, day: string, change: { log?: string; activity?: string } = {}) =>
  call(who).rpc("save_logbook_entry", {
    p_internship_id: id,
    p_log_id: change.log ?? NONE,
    p_worked_on: day,
    p_activity: change.activity ?? "Menulis kode",
  });
const check = (who: Person, id: string, logs: string[], isConfirmed = true, note = "") =>
  call(who).rpc("review_logbook", {
    p_internship_id: id,
    p_log_ids: logs,
    p_is_confirmed: isConfirmed,
    p_feedback: note,
  });
const upload = async (who: Person, id: string, extension = "pdf") => {
  const started = must(
    await call(who).rpc("start_upload", { p_bucket: "internships", p_target_id: id, p_extension: extension }),
  );
  await server.rpc("confirm_upload", { p_upload_id: started[0]!.upload_id });
  return started[0]!.upload_id;
};
const report = (who: Person, id: string, uploadId: string) =>
  call(who).rpc("submit_internship_report", { p_internship_id: id, p_upload_id: uploadId });
const sendBack = (who: Person, id: string, note: string) =>
  call(who).rpc("return_internship_report", { p_internship_id: id, p_note: note });
const grade = (who: Person, id: string, field: number, supervisor: number) =>
  call(who).rpc("grade_internship", { p_internship_id: id, p_field_score: field, p_supervisor_score: supervisor });
const waitingLogs = async (id: string) =>
  must(await server.from("internship_logs").select("id").eq("internship_id", id).eq("status", "pending")).map(
    (row) => row.id,
  );

describe("the SKS needed in the KRS", () => {
  const setSks = async (course: { id: string }, sks: number) =>
    must(await server.from("courses").update({ sks }).eq("id", course.id).select("id"));
  /** Passes this many courses of 6 SKS and the small one. The failed course must never count. */
  const pass = async (count: number) => {
    const taken = [...courses.slice(0, count), small, failed];
    const old = must(await server.from("enrollments").select("id").eq("student_id", ids.near)).map((row) => row.id);
    await server.from("grades").delete().in("enrollment_id", old);
    await server.from("enrollments").delete().in("id", old);
    const rows = taken.map((course) => ({ id: randomUUID(), student_id: ids.near, class_id: course.classId }));
    must(await server.from("enrollments").insert(rows).select("id"));
    const graded = rows.map((row, index) => {
      const isFailed = taken[index] === failed;
      return {
        enrollment_id: row.id,
        final_score: isFailed ? 45 : 90,
        letter: isFailed ? "D" : "A",
        points: isFailed ? 1 : 4,
      };
    });
    must(await server.from("grades").insert(graded).select("id"));
  };
  const submit = async (classId: string) => {
    const krsId = must(await call("near").rpc("save_krs_draft", { p_class_ids: [classId] }));
    return { krsId, error: (await call("near").rpc("submit_krs", { p_krs_id: krsId })).error };
  };

  it("is 80 for Kerja Praktik and 100 for Kuliah Kerja Nyata, and names the class", async () => {
    await pass(13);
    await setSks(small, 1);
    const tooEarly = await submit(ids.firstClass);
    expect(tooEarly.error).toMatchObject({ message: "internship_requirements", details: ids.firstClass });

    await pass(16);
    await setSks(small, 3);
    expect((await submit(ids.communityClass)).error).toMatchObject({
      message: "internship_requirements",
      details: ids.communityClass,
    });
    await setSks(small, 4);
    const allowed = await submit(ids.communityClass);
    expect(allowed.error).toBeNull();
    const back = { p_krs_id: allowed.krsId, p_decision: "rejected" as const, p_note: "Ulangi" };
    expect(await codeOf(call("advisor").rpc("review_krs", back))).toBeNull();
  });

  it("lets a student with exactly 80 in, and the approved KRS opens the first step", async () => {
    await pass(13);
    await setSks(small, 2);
    const { krsId, error } = await submit(ids.firstClass);
    expect(error).toBeNull();
    expect(
      await codeOf(call("advisor").rpc("review_krs", { p_krs_id: krsId, p_decision: "approved", p_note: "" })),
    ).toBeNull();
    const taken = must(
      await server.from("enrollments").select("id").eq("student_id", ids.near).eq("class_id", ids.firstClass).single(),
    );
    expect(await codeOf(propose("near", taken.id))).toBeNull();
  });
});

describe("from the place to the grade", () => {
  let id: string;

  it("takes a place only from a student who has the course", async () => {
    expect(await codeOf(propose("writer", enrollment.slow))).toBe("not_registered");
    expect(await codeOf(propose("writer", randomUUID()))).toBe("not_registered");
    expect(await codeOf(propose("supervisor", enrollment.writer))).toBe("not_allowed");
    const wrong: [Place, string][] = [
      [{ place: " " }, "place_required"],
      [{ location: "" }, "location_required"],
      [{ plan: " " }, "plan_required"],
      [{ mentor: "" }, "mentor_required"],
      [{ until: dayOf(-20) }, "invalid_dates"],
      [{ until: dayOf(400) }, "invalid_dates"],
    ];
    for (const [change, code] of wrong) {
      expect(await codeOf(propose("writer", enrollment.writer, change)), code).toBe(code);
    }
    id = must(await propose("writer", enrollment.writer));
    expect(await internshipOf("writer")).toMatchObject({ id, status: "submitted", supervisor_id: null });
    // The student with exactly 80 SKS proposed a place too.
    const told = (await notified("coordinator", "internship_submitted")).filter(({ href }) => href?.endsWith(id));
    expect(told).toMatchObject([{ params: { title: "Kantor Uji" }, href: `/lecturer/internship/${id}` }]);
  });

  it("lets only the coordinator return it with a note, or approve it with a supervisor", async () => {
    for (const who of ["writer", "supervisor", "stranger", "admin", "parent", "advisor"] as const) {
      expect(await codeOf(review(who, id, ids.supervisor)), who).toBe("not_allowed");
    }
    expect(await codeOf(review("coordinator", id, null))).toBe("note_required");
    expect(await codeOf(review("coordinator", id, null, "Terlalu umum"))).toBeNull();
    expect(await internshipOf("writer")).toMatchObject({ status: "returned", note: "Terlalu umum" });
    expect(await codeOf(review("coordinator", id, ids.supervisor))).toBe("wrong_step");

    // The same row again, also after two clicks.
    const again = await Promise.all([1, 2].map(() => propose("writer", enrollment.writer, { place: "Kantor Baru" })));
    expect(again.map(({ data }) => data)).toEqual([id, id]);
    expect(await internshipOf("writer")).toMatchObject({ status: "submitted", place: "Kantor Baru", note: null });
    expect(await codeOf(review("coordinator", id, randomUUID()))).toBe("supervisor_required");
  });

  it("does not let anyone skip a step", async () => {
    // Nothing works before the place is approved.
    expect(await codeOf(write("writer", id, dayOf(0)))).toBe("wrong_step");
    expect((await call("writer").rpc("start_upload", uploadOf(id))).error).not.toBeNull();
    expect(await codeOf(grade("supervisor", id, 90, 90))).not.toBeNull();

    expect(await codeOf(review("coordinator", id, ids.supervisor))).toBeNull();
    expect(await notified("writer", "internship_approved")).toHaveLength(1);
    expect(await notified("supervisor", "internship_supervisor")).toHaveLength(1);
    expect(await codeOf(propose("writer", enrollment.writer))).toBe("wrong_step");
    // No report without the logbook, and no grade without the report.
    expect(await codeOf(report("writer", id, await upload("writer", id)))).toBe("logbook_missing");
    expect(await codeOf(grade("supervisor", id, 90, 90))).toBe("wrong_step");
    expect(await codeOf(sendBack("supervisor", id, "Belum ada"))).toBe("wrong_step");
  });

  it("keeps the logbook honest", async () => {
    expect(await codeOf(write("writer", id, dayOf(1)))).toBe("invalid_date");
    expect(await codeOf(write("writer", id, dayOf(-21)))).toBe("invalid_date");
    expect(await codeOf(write("writer", id, dayOf(0), { activity: " " }))).toBe("activity_required");
    for (const who of ["slow", "supervisor", "parent"] as const) {
      expect(await codeOf(write(who, id, dayOf(0))), who).toBe("not_allowed");
    }
    expect(await codeOf(write("writer", id, dayOf(0)))).toBeNull();
    expect(await codeOf(write("writer", id, dayOf(0)))).toBe("entry_exists");
    const [log] = await waitingLogs(id);

    for (const who of ["writer", "coordinator", "stranger", "admin"] as const) {
      expect(await codeOf(check(who, id, [log!])), who).toBe("not_allowed");
    }
    expect(await codeOf(check("supervisor", id, []))).toBe("not_allowed");
    expect(await codeOf(check("supervisor", id, [log!, randomUUID()]))).toBe("not_allowed");
    expect(await codeOf(check("supervisor", id, [log!], false))).toBe("note_required");
    expect(await codeOf(check("supervisor", id, [log!], false, "Tulis hasilnya"))).toBeNull();
    expect(await codeOf(check("supervisor", id, [log!]))).toBe("already_reviewed");
    expect(
      await codeOf(write("writer", id, dayOf(0), { log: log!, activity: "Menulis kode dan mengujinya" })),
    ).toBeNull();
    expect(await codeOf(check("supervisor", id, [log!], true, "Bagus"))).toBeNull();
    expect(await codeOf(write("writer", id, dayOf(0), { log: log! }))).toBe("already_reviewed");

    // Six more make seven, which is one too few.
    for (let day = 1; day <= 6; day += 1) expect(await codeOf(write("writer", id, dayOf(-day)))).toBeNull();
    expect(await codeOf(report("writer", id, await upload("writer", id)))).toBe("logbook_missing");
    expect(await codeOf(check("supervisor", id, await waitingLogs(id)))).toBeNull();
    expect(await codeOf(report("writer", id, await upload("writer", id)))).toBe("logbook_missing");
    expect(await codeOf(write("writer", id, dayOf(-7)))).toBeNull();
    expect(await codeOf(check("supervisor", id, await waitingLogs(id)))).toBeNull();
    // One unread message, however many days were written.
    expect(await notified("supervisor", "logbook_written")).toHaveLength(1);
  });

  it("takes a report as a PDF, which the supervisor can send back", async () => {
    for (const who of ["slow", "supervisor"] as const) {
      expect((await call(who).rpc("start_upload", uploadOf(id))).error, who).not.toBeNull();
    }
    expect(await codeOf(report("writer", id, await upload("writer", id, "docx")))).toBe("file_type");
    expect((await report("writer", id, await upload("writer", id))).data).toBeNull();
    // The path of the file that is no longer used.
    expect((await report("writer", id, await upload("writer", id))).data).toContain(id);
    expect(await notified("supervisor", "internship_report")).toHaveLength(1);

    expect(await codeOf(sendBack("coordinator", id, "Perbaiki"))).toBe("not_allowed");
    expect(await codeOf(sendBack("supervisor", id, " "))).toBe("note_required");
    expect(await codeOf(sendBack("supervisor", id, "Tambahkan lampiran"))).toBeNull();
    expect(await internshipOf("writer")).toMatchObject({ status: "active", note: "Tambahkan lampiran" });
    expect(await codeOf(grade("supervisor", id, 90, 90))).toBe("wrong_step");
    expect(await codeOf(report("writer", id, await upload("writer", id)))).toBeNull();
    expect(await internshipOf("writer")).toMatchObject({ status: "report", note: null });
  });

  it("is graded once, with 40% from the field supervisor", async () => {
    for (const who of ["writer", "coordinator", "stranger", "admin"] as const) {
      expect(await codeOf(grade(who, id, 90, 90)), who).toBe("not_allowed");
    }
    expect(await codeOf(grade("supervisor", id, 101, 90))).toBe("invalid_score");
    expect(await codeOf(grade("supervisor", id, 90, null as unknown as number))).toBe("invalid_score");
    // Two clicks at the same time.
    const both = await Promise.all([1, 2].map(() => codeOf(grade("supervisor", id, 83.33, 66.67))));
    expect(both.sort()).toEqual([null, "wrong_step"].sort());
    const rows = must(
      await call("writer").from("grades").select("final_score, letter").eq("enrollment_id", enrollment.writer),
    );
    expect(rows).toHaveLength(1);
    expect([Number(rows[0]!.final_score), rows[0]!.letter]).toEqual([internshipScore(83.33, 66.67), "B"]);
    expect(await notified("writer", "internship_graded")).toMatchObject([{ params: { letter: "B" } }]);
    expect(await codeOf(write("writer", id, dayOf(-8)))).toBe("wrong_step");
    expect(await codeOf(propose("writer", enrollment.writer))).toBe("not_registered");

    const history = must(await call("admin").rpc("change_history", { p_kind: "grades", p_query: "", p_page: 1 }));
    expect(history.some((row) => row.action === "internship_graded")).toBe(true);
  });
});

const uploadOf = (id: string) => ({ p_bucket: "internships", p_target_id: id, p_extension: "pdf" });

describe("access", () => {
  it("shows an internship only to the student, the coordinator, the supervisor, and admins", async () => {
    const { id } = await internshipOf("writer");
    for (const who of ["parent", "advisor", "stranger", "slow"] as const) {
      expect(must(await call(who).from("internships").select("id").eq("id", id)), who).toEqual([]);
      expect(must(await call(who).from("internship_logs").select("id").eq("internship_id", id)), who).toEqual([]);
      expect(must(await call(who).rpc("internship_overview", { p_internship_id: id })), who).toEqual([]);
    }
    const duties = async (who: Person) =>
      must(await call(who).rpc("internship_overview", { p_internship_id: id })).map((row) => [
        row.is_coordinator,
        row.is_supervisor,
        row.confirmed_entries,
      ]);
    expect(await duties("writer")).toEqual([[false, false, 8]]);
    expect(await duties("coordinator")).toEqual([[true, false, 8]]);
    expect(await duties("supervisor")).toEqual([[false, true, 8]]);
    expect(await duties("admin")).toEqual([[false, false, 8]]);
    expect(must(await call("supervisor").from("internship_logs").select("id").eq("internship_id", id))).toHaveLength(8);
  });

  it("tells parents only the published grade", async () => {
    const told = must(
      await server.from("notifications").select("message_key").eq("profile_id", people.parent.profileId!),
    );
    expect(told.every(({ message_key }) => message_key.startsWith("child_"))).toBe(true);
    const record = must(await call("parent").rpc("student_record", { p_student_id: ids.writer }));
    expect(record).toMatchObject([{ letter: "B" }]);
  });

  it("allows no direct writes, nothing for visitors, and no internal functions", async () => {
    const { id } = await internshipOf("writer");
    for (const table of ["internships", "internship_logs"] as const) {
      expect((await visitor().from(table).select("id")).error?.code, table).toBe(DENIED);
      expect((await call("writer").from(table).delete().eq("id", id)).error?.code, table).toBe(DENIED);
    }
    const forged = await call("writer").from("internships").update({ field_score: 100 }).eq("id", id);
    expect(forged.error?.code).toBe(DENIED);
    const hidden = [
      call("writer").rpc("lock_internship", { p_internship_id: id, p_duty: "student", p_steps: ["finished"] }),
      visitor().rpc("internship_overview"),
      visitor().rpc("grade_internship", { p_internship_id: id, p_field_score: 100, p_supervisor_score: 100 }),
    ];
    for (const { error } of await Promise.all(hidden)) expect(error?.code).toBe(DENIED);
  });
});

describe("an internship that takes two semesters", () => {
  it("goes on with the same place and logbook when the course is taken again", async () => {
    const id = must(await propose("slow", enrollment.slow));
    expect(await codeOf(review("coordinator", id, ids.supervisor))).toBeNull();
    expect(await codeOf(write("slow", id, dayOf(0)))).toBeNull();

    await server.from("semesters").update({ is_active: false }).eq("id", ids.first);
    await server.from("semesters").update({ is_active: true }).eq("id", ids.second);
    // What an approved KRS does.
    must(
      await server
        .from("enrollments")
        .insert({ id: enrollment.slowAgain, student_id: ids.slow, class_id: ids.secondClass })
        .select("id"),
    );
    expect(await internshipOf("slow")).toMatchObject({ id, status: "active", enrollment_id: enrollment.slowAgain });
    expect(await codeOf(write("slow", id, dayOf(-1)))).toBeNull();
    const inProgress = must(await call("slow").rpc("thesis_in_progress", { p_student_id: ids.slow }));
    expect(inProgress.map((row) => row.semester_id)).toEqual([ids.first]);
  });
});
