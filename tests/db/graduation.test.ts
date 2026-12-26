import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ACTIVITY_KINDS, ACTIVITY_POINTS, predicateOf } from "@/lib/academic/graduation";

import { TEST_CODE } from "./cleanup";
import { createTestUser, must, server, visitor, type TestUser } from "./helpers";

const DENIED = "42501";
const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const at = (offset: number) => new Date(Date.now() + offset).toISOString();
const tag = randomUUID().slice(0, 8);
const place = `${TEST_CODE}Aula ${tag}`;

const STUDENTS = ["top", "failed", "slow", "good", "fair", "low", "other"] as const;
type Student = (typeof STUDENTS)[number];
type Name = Student | "advisor" | "stranger" | "parent" | "admin";
const people = {} as Record<Name, TestUser>;
const call = (name: Name) => people[name].client;
const student = Object.fromEntries(STUDENTS.map((name) => [name, randomUUID()])) as Record<Student, string>;
const id = { faculty: randomUUID(), program: randomUUID(), advisor: randomUUID(), stranger: randomUUID() };
/** Nine semesters. The active one is the last. Most students took their last course in the eighth. */
const semesters = Array.from({ length: 9 }, () => randomUUID());
/** 24 courses of 6 SKS, which makes 144. */
const courses = Array.from({ length: 24 }, () => randomUUID());
const klass = [0, 7, 8].map((semester) => ({ semester, ids: courses.map(() => randomUUID()) }));
let activeBefore: string | undefined;

const codeOf = async (result: PromiseLike<{ error: { message: string } | null }>) =>
  (await result).error?.message ?? null;
/** The points of the 24 courses of each student, and the semester of the last one. */
const GRADES: Record<Student, { points: number; last: 7 | 8; hasFailed?: boolean }> = {
  top: { points: 3.7, last: 7 },
  failed: { points: 3.7, last: 7, hasFailed: true },
  slow: { points: 3.7, last: 8 },
  good: { points: 3.3, last: 7 },
  fair: { points: 3.0, last: 7 },
  low: { points: 2.3, last: 7 },
  other: { points: 3.0, last: 7 },
};
const LETTERS: Record<number, string> = { 3.7: "A-", 3.3: "B+", 3: "B", 2.3: "C+", 1: "D" };
const EXPECTED = {
  top: "honors",
  failed: "very_satisfactory",
  slow: "very_satisfactory",
  good: "very_satisfactory",
  fair: "satisfactory",
  low: null,
} as const;

/** A proof that was looked at already, as if the student had uploaded it. */
async function proof(name: Student) {
  const upload = randomUUID();
  must(
    await server
      .from("file_uploads")
      .insert({
        id: upload,
        profile_id: people[name].profileId!,
        bucket: "activity-proofs",
        target_id: student[name],
        path: `${student[name]}/${upload}.pdf`,
        checked_at: at(0),
      })
      .select("id"),
  );
  return upload;
}

beforeAll(async () => {
  const roles = [
    ...STUDENTS.map((name) => [name, "student"] as const),
    ["advisor", "lecturer"] as const,
    ["stranger", "lecturer"] as const,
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

  const code = `${TEST_CODE}G${tag}`;
  const name = { id: "Uji" };
  const year = 2100 + Math.floor(Math.random() * 90);
  const enrollments = STUDENTS.flatMap((who) =>
    courses.flatMap((_, index) => {
      const { points, last, hasFailed } = GRADES[who];
      const taken = (semester: number, given: number) => ({
        id: randomUUID(),
        student_id: student[who],
        class_id: klass.find((row) => row.semester === semester)!.ids[index]!,
        points: given,
      });
      // The first course was failed once, and passed later.
      return [
        ...(index === 0 && hasFailed ? [taken(0, 1)] : []),
        taken(index === 0 || !hasFailed || index > 1 ? last : 0, points),
      ];
    }),
  );
  const steps = [
    () => server.from("faculties").insert({ id: id.faculty, code, name }),
    () =>
      server.from("study_programs").insert({
        id: id.program,
        faculty_id: id.faculty,
        code,
        name,
        degree: "S1",
        registration_fee: 1,
        fee_per_sks: 1,
      }),
    () =>
      server.from("semesters").insert(
        semesters.map((semester, index) => {
          const first = year + Math.floor(index / 2);
          return {
            id: semester,
            academic_year: `${first}/${first + 1}`,
            term: index % 2 === 0 ? ("ganjil" as const) : ("genap" as const),
            // Before those of every other test, which would count as semesters of study too.
            starts_on: `19${10 + index}-01-04`,
            ends_on: `19${10 + index}-05-01`,
            krs_opens_at: at(-DAY),
            krs_closes_at: at(DAY),
            is_active: index === 8,
          };
        }),
      ),
    () =>
      server.from("courses").insert(
        courses.map((course, index) => ({
          id: course,
          study_program_id: id.program,
          code: `${code}-${index}`,
          name,
          sks: 6,
          recommended_semester: 1,
          is_required: true,
        })),
      ),
    () =>
      server.from("lecturers").insert(
        (["advisor", "stranger"] as const).map((who, index) => ({
          id: id[who],
          profile_id: people[who].profileId!,
          nidn: `G${tag}${index}`,
          faculty_id: id.faculty,
        })),
      ),
    () =>
      server.from("students").insert(
        STUDENTS.map((who, index) => ({
          id: student[who],
          profile_id: people[who].profileId!,
          nim: `G${tag}${index}`,
          study_program_id: id.program,
          advisor_id: id.advisor,
          entry_year: year,
        })),
      ),
    () =>
      server
        .from("parent_links")
        .insert({ parent_profile_id: people.parent.profileId!, student_id: student.top, relationship: "mother" }),
    () =>
      server.from("classes").insert(
        klass.flatMap(({ semester, ids }) =>
          ids.map((classId, index) => ({
            id: classId,
            course_id: courses[index]!,
            semester_id: semesters[semester]!,
            lecturer_id: id.advisor,
            section: "A",
            capacity: 30,
            grades_published_at: at(-DAY),
          })),
        ),
      ),
    () =>
      server
        .from("enrollments")
        .insert(enrollments.map((row) => ({ id: row.id, student_id: row.student_id, class_id: row.class_id }))),
    () =>
      server
        .from("grades")
        .insert(
          enrollments.map(({ id: enrollment_id, points }) => ({ enrollment_id, points, letter: LETTERS[points]! })),
        ),
    () =>
      server.from("theses").insert(
        STUDENTS.map((who) => ({
          student_id: student[who],
          title: "Uji",
          abstract: "Uji",
          preferred_supervisor_id: id.advisor,
          status: "finished" as const,
          final_file_path: "uji.pdf",
        })),
      ),
    // 100 points in total, except for the last one.
    () =>
      server.from("activity_claims").insert(
        STUDENTS.flatMap((who) =>
          (who === "other" ? [50] : [50, 50]).map((points) => ({
            student_id: student[who],
            kind: "committee",
            title: "Uji",
            held_on: "2026-01-01",
            points,
            file_path: "uji.pdf",
            status: "approved",
            decided_at: at(0),
          })),
        ),
      ),
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(error.message);
  }
}, 60_000);

afterAll(async () => {
  await server.from("semesters").update({ is_active: false }).in("id", semesters);
  if (activeBefore) await server.from("semesters").update({ is_active: true }).eq("id", activeBefore);
  await server.from("ceremonies").delete().like("location", `${TEST_CODE}%`);
  // The shared cleanup finds a semester by its classes, and most of these have none.
  const used = klass.map(({ semester }) => semesters[semester]!);
  must(
    await server
      .from("semesters")
      .delete()
      .in(
        "id",
        semesters.filter((semester) => !used.includes(semester)),
      )
      .select("id"),
  );
});

const clear = (who: Student, kind: string, isCleared = true, by: Name = "admin", note = "") =>
  codeOf(
    call(by).rpc("set_clearance", {
      p_student_id: student[who],
      p_kind: kind,
      p_is_cleared: isCleared,
      p_note: note,
    }),
  );
const register = (who: Name) => codeOf(call(who).rpc("register_graduation"));
const openPeriod = (from: number, to: number, by: Name = "admin") =>
  codeOf(call(by).rpc("save_graduation_period", { p_opens_at: at(from), p_closes_at: at(to) }));
const registrationOf = async (who: Student) =>
  must(
    await server
      .from("graduation_registrations")
      .select("*")
      .eq("student_id", student[who])
      .order("created_at", { ascending: false })
      .limit(1),
  )[0]!;
const decide = async (who: Student, isApproved: boolean, note = "", by: Name = "admin") =>
  codeOf(
    call(by).rpc("decide_graduation", {
      p_registration_id: (await registrationOf(who)).id,
      p_is_approved: isApproved,
      p_note: note,
    }),
  );
const notified = async (who: Name, key: string) =>
  must(
    await server.from("notifications").select("href").eq("profile_id", people[who].profileId!).eq("message_key", key),
  );

describe("the rules", () => {
  it("has the same points and predicates as the app", async () => {
    for (const kind of ACTIVITY_KINDS)
      expect(must(await server.rpc("activity_kind_points", { p_kind: kind }))).toBe(ACTIVITY_POINTS[kind]);
    const results = [2.75, 2.76, 3, 3.01, 3.5, 3.51, 4].flatMap((gpa) =>
      [8, 9].flatMap((semesters) => [false, true].map((hasFailed) => ({ gpa, semesters, hasFailed }))),
    );
    await Promise.all(
      results.map(async (result) => {
        const { data, error } = await server.rpc("graduation_predicate", {
          p_gpa: result.gpa,
          p_semesters: result.semesters,
          p_has_failed: result.hasFailed,
        });
        expect(error).toBeNull();
        expect(data, JSON.stringify(result)).toBe(predicateOf(result));
      }),
    );
  });

  it("keeps the internal functions on the server", async () => {
    const calls = [
      call("top").rpc("graduation_facts", { p_student_id: student.top }),
      call("top").rpc("can_graduate", { p_student_id: student.top }),
      call("top").rpc("activity_points", { p_student_id: student.top }),
      call("top").rpc("record_ceremony_check_in", {
        p_ceremony_id: randomUUID(),
        p_profile_id: people.top.profileId!,
      }),
      call("top").rpc("verify_graduation", { p_code: "AAAAAAAAAAAA" }),
      visitor().rpc("register_graduation"),
      visitor().rpc("tracer_results"),
    ];
    for (const { error } of await Promise.all(calls)) expect(error?.code).toBe(DENIED);
  });
});

describe("activity points", () => {
  const submit = async (kind = "committee", title = "Panitia Uji", heldOn = "2026-01-02", upload?: string) =>
    call("other").rpc("submit_activity", {
      p_kind: kind,
      p_title: title,
      // The student entered in the far future, because the test semesters are there.
      p_held_on: heldOn,
      p_upload_id: upload ?? randomUUID(),
    });

  it("checks the date, the title, the kind, and the file", async () => {
    expect((await submit()).error?.message).toBe("invalid_date");
    await server.from("students").update({ entry_year: 2020 }).eq("id", student.other);
    expect((await submit("committee", "  ")).error?.message).toBe("title_required");
    expect((await submit("party")).error?.message).toBe("not_allowed");
    expect((await submit("committee", "Uji", "2999-01-01")).error?.message).toBe("invalid_date");
    expect((await submit()).error?.message).toBe("upload_missing");
    // A file of someone else does not count either.
    expect((await submit("committee", "Uji", "2026-01-02", await proof("top"))).error?.message).toBe("upload_missing");
    const denied = await call("other").rpc("start_upload", {
      p_bucket: "activity-proofs",
      p_target_id: student.top,
      p_extension: "pdf",
    });
    expect(denied.error?.message).toBe("not_allowed");
    const wrongType = await call("other").rpc("start_upload", {
      p_bucket: "activity-proofs",
      p_target_id: student.other,
      p_extension: "docx",
    });
    expect(wrongType.error?.message).toBe("file_type");
  });

  it("counts a proof only after the dosen wali accepts it", async () => {
    const points = async () => must(await server.rpc("activity_points", { p_student_id: student.other }));
    const claimId = must(await submit("committee", "Uji", "2026-01-02", await proof("other")));
    expect(await points()).toBe(50);
    expect(await notified("advisor", "activity_waiting")).toHaveLength(1);
    const review = (who: Name, isApproved: boolean, note = "", target = claimId) =>
      codeOf(call(who).rpc("review_activity", { p_claim_id: target, p_is_approved: isApproved, p_note: note }));
    for (const who of ["stranger", "other", "admin", "parent"] as const)
      expect(await review(who, true), who).toBe("not_allowed");
    expect(await review("advisor", false)).toBe("note_required");
    expect(await review("advisor", true)).toBeNull();
    expect(await review("advisor", false, "Terlambat")).toBe("already_decided");
    expect(await points()).toBe(65);
    expect(await codeOf(call("other").rpc("withdraw_activity", { p_claim_id: claimId }))).toBe("already_decided");

    const second = must(await submit("training", "Uji", "2026-01-02", await proof("other")));
    expect(await codeOf(call("top").rpc("withdraw_activity", { p_claim_id: second }))).toBe("not_allowed");
    expect(must(await call("other").rpc("withdraw_activity", { p_claim_id: second }))).toContain(".pdf");
    expect(await points()).toBe(65);
  });

  it("adds 10 for an event only after the check-in", async () => {
    const [event] = must(
      await server
        .from("events")
        .insert({
          title: `${TEST_CODE}${tag}`,
          description: "Uji",
          kind: "seminar",
          location: "Uji",
          starts_at: at(-HOUR),
          ends_at: at(HOUR),
          quota: 5,
          registration_closes_at: at(-HOUR),
        })
        .select("id"),
    );
    must(
      await server
        .from("event_registrations")
        .insert({ event_id: event!.id, profile_id: people.other.profileId! })
        .select("id"),
    );
    const points = async () => must(await server.rpc("activity_points", { p_student_id: student.other }));
    expect(await points()).toBe(65);
    must(await server.rpc("record_event_check_in", { p_event_id: event!.id, p_profile_id: people.other.profileId! }));
    expect(await points()).toBe(75);
  });

  it("shows proofs only to the student, the dosen wali, and admins", async () => {
    const seen = async (who: Name) =>
      must(await call(who).from("activity_claims").select("id").eq("student_id", student.top)).length;
    expect([await seen("top"), await seen("advisor"), await seen("admin")]).toEqual([2, 2, 2]);
    expect([await seen("other"), await seen("stranger"), await seen("parent")]).toEqual([0, 0, 0]);
    const forged = await call("top").from("activity_claims").update({ points: 500 }).eq("student_id", student.top);
    expect(forged.error?.code).toBe(DENIED);
  });
});

describe("yudisium", () => {
  it("needs an open period and every requirement", async () => {
    expect(await register("top")).toBe("period_closed");
    expect(await openPeriod(-DAY, DAY, "advisor")).toBe("not_allowed");
    expect(await openPeriod(DAY, -DAY)).toBe("invalid_dates");
    expect(await openPeriod(DAY, 2 * DAY)).toBeNull();
    expect(await register("top")).toBe("period_closed");
    expect(await openPeriod(-DAY, DAY)).toBeNull();
    // The library and the lab are missing.
    expect(await register("top")).toBe("not_ready");
    expect(await register("parent")).toBe("not_allowed");

    expect(await clear("top", "library", true, "advisor")).toBe("not_allowed");
    expect(await clear("top", "canteen")).toBe("not_allowed");
    expect(await clear("top", "library", false)).toBe("note_required");
    expect(await clear("top", "library", false, "admin", "Satu buku")).toBeNull();
    expect(await clear("top", "lab")).toBeNull();
    expect(await register("top")).toBe("not_ready");
    expect(await clear("top", "library")).toBeNull();

    // One after another, everything else is taken away and given back.
    const isReady = async () => {
      const code = await register("top");
      if (code !== null) expect(code).toBe("not_ready");
      else expect(await codeOf(call("top").rpc("withdraw_graduation"))).toBeNull();
      return code === null;
    };
    expect(await isReady()).toBe(true);
    const claims = () => server.from("activity_claims");
    await claims().update({ points: 49 }).eq("student_id", student.top);
    expect(await isReady()).toBe(false);
    await claims().update({ points: 50 }).eq("student_id", student.top);
    const bill = {
      student_id: student.top,
      semester_id: semesters[8]!,
      kind: "registration" as const,
      due_at: at(DAY),
    };
    const billId = must(await server.from("bills").insert(bill).select("id"))[0]!.id;
    expect(await isReady()).toBe(false);
    await server.from("bills").delete().eq("id", billId);
    const theses = () => server.from("theses");
    await theses().update({ final_file_path: null }).eq("student_id", student.top);
    expect(await isReady()).toBe(false);
    await theses().update({ final_file_path: "uji.pdf" }).eq("student_id", student.top);
    const lastClass = klass[1]!.ids[23]!;
    const taken = must(
      await server.from("enrollments").select("id").eq("student_id", student.top).eq("class_id", lastClass).single(),
    );
    await server.from("grades").update({ points: 1, letter: "D" }).eq("enrollment_id", taken.id);
    expect(await isReady()).toBe(false);
    await server.from("grades").update({ points: 3.7, letter: "A-" }).eq("enrollment_id", taken.id);
    expect(await isReady()).toBe(true);
  });

  it("lets the student register once, take it back, and hear why it was sent back", async () => {
    expect(await register("top")).toBeNull();
    expect(await register("top")).toBe("already_registered");
    expect(await codeOf(call("top").rpc("withdraw_graduation"))).toBeNull();
    expect(await codeOf(call("top").rpc("withdraw_graduation"))).toBe("already_decided");
    expect(await register("top")).toBeNull();
    for (const who of ["advisor", "top", "parent"] as const)
      expect(await decide("top", true, "", who), who).toBe("not_allowed");
    expect(await decide("top", false)).toBe("note_required");
    expect(await decide("top", false, "Lengkapi data")).toBeNull();
    expect(await decide("top", true)).toBe("already_decided");
    expect(await notified("top", "graduation_rejected")).toHaveLength(1);
    expect(await register("top")).toBeNull();
  });

  it("checks everything again before the student is graduated", async () => {
    expect(await clear("top", "library", false, "admin", "Buku hilang")).toBeNull();
    expect(await decide("top", true)).toBe("not_ready");
    expect(must(await server.from("students").select("status").eq("id", student.top).single()).status).toBe("active");
    expect(await clear("top", "library")).toBeNull();
    expect(await decide("top", true)).toBeNull();
    expect(must(await server.from("students").select("status").eq("id", student.top).single()).status).toBe(
      "graduated",
    );
    expect(await notified("top", "graduated")).toHaveLength(1);
    const logged = must(await server.from("audit_logs").select("action").eq("entity_id", student.top));
    expect(logged).toEqual([{ action: "graduated" }]);
    expect(await register("top")).toBe("not_allowed");
    expect(await clear("top", "lab", false, "admin", "Uji")).toBe("not_allowed");
  });

  it("gives each predikat by the IPK, the length of study, and failed courses", async () => {
    const others = (Object.keys(EXPECTED) as (keyof typeof EXPECTED)[]).filter((who) => who !== "top");
    await Promise.all(
      others.map(async (who) => {
        expect(await clear(who, "library")).toBeNull();
        expect(await clear(who, "lab")).toBeNull();
        expect(await register(who), who).toBeNull();
        expect(await decide(who, true), who).toBeNull();
      }),
    );
    for (const who of Object.keys(EXPECTED) as (keyof typeof EXPECTED)[]) {
      const row = await registrationOf(who);
      expect([who, row.predicate, row.gpa, row.passed_sks, row.semesters]).toEqual([
        who,
        EXPECTED[who],
        GRADES[who].points,
        144,
        GRADES[who].last + 1,
      ]);
    }
  });

  it("confirms the code of the papers, and nothing else", async () => {
    const { code } = await registrationOf("top");
    const [row] = must(await server.rpc("verify_graduation", { p_code: code! }));
    expect(row).toMatchObject({ degree: "S1", predicate: "honors" });
    expect(must(await server.rpc("verify_graduation", { p_code: "AAAAAAAAAAAA" }))).toEqual([]);
  });

  it("tells parents the result, but not the notes", async () => {
    const [row] = must(await call("parent").rpc("graduation_progress", { p_student_id: student.top }));
    expect(row).toMatchObject({ status: "graduated", registration: "approved", predicate: "honors", points: 100 });
    const other = await call("parent").rpc("graduation_progress", { p_student_id: student.good });
    expect(other.error?.message).toBe("not_allowed");
    for (const table of ["graduation_clearances", "graduation_registrations", "ceremony_registrations"] as const) {
      expect(must(await call("parent").from(table).select("id")), table).toEqual([]);
      expect(must(await call("other").from(table).select("id")), table).toEqual([]);
      expect((await call("top").from(table).delete().eq("student_id", student.top)).error?.code, table).toBe(DENIED);
    }
  });
});

describe("wisuda", () => {
  let ceremony: string;
  const save = (values: Partial<{ start: number; end: number; closes: number; quota: number; at: string }>, by: Name) =>
    call(by).rpc("save_ceremony", {
      p_ceremony_id: (ceremony ?? null) as string,
      p_starts_at: at(values.start ?? 3 * DAY),
      p_ends_at: at(values.end ?? 3 * DAY + 3 * HOUR),
      p_location: values.at ?? place,
      p_quota: values.quota ?? 2,
      p_registration_closes_at: at(values.closes ?? DAY),
    });
  const seat = (who: Name, toga = "M", guests = 2) =>
    call(who).rpc("register_ceremony", { p_ceremony_id: ceremony, p_toga_size: toga, p_guests: guests });
  const checkIn = (who: Name) =>
    server.rpc("record_ceremony_check_in", { p_ceremony_id: ceremony, p_profile_id: people[who].profileId! });

  it("is made by an admin with a place and valid times", async () => {
    expect((await save({}, "advisor")).error?.message).toBe("not_allowed");
    expect((await save({ at: " " }, "admin")).error?.message).toBe("location_required");
    expect((await save({ closes: 4 * DAY }, "admin")).error?.message).toBe("invalid_dates");
    expect((await save({ quota: 0 }, "admin")).error?.message).toBe("invalid_quota");
    ceremony = must(await save({}, "admin"));
  });

  it("gives the last seat to one graduate only", async () => {
    expect((await seat("other")).error?.message).toBe("not_graduated");
    expect((await seat("top", "XS")).error?.message).toBe("toga_required");
    expect((await seat("top", "M", 3)).error?.message).toBe("invalid_guests");
    expect(must(await seat("top"))).toBe(1);

    const rivals = ["good", "fair", "low", "slow", "failed"] as const;
    const results = await Promise.all(rivals.map((who) => seat(who)));
    expect(results.filter(({ data }) => data === 2)).toHaveLength(1);
    expect(results.filter(({ error }) => error?.message === "ceremony_full")).toHaveLength(4);
    const [totals] = must(await call("other").rpc("ceremony_seats")).filter((row) => row.ceremony_id === ceremony);
    expect(totals!.taken).toBe(2);
  });

  it("keeps the seat when the toga changes, and gives a free one to the next", async () => {
    expect(must(await seat("top", "XL", 0))).toBe(1);
    const own = must(await call("top").from("ceremony_registrations").select("toga_size, guests, seat_number"));
    expect(own).toEqual([{ toga_size: "XL", guests: 0, seat_number: 1 }]);
    expect((await save({ quota: 1 }, "admin")).error?.message).toBe("quota_too_small");
    expect(await codeOf(call("top").rpc("cancel_ceremony_registration", { p_ceremony_id: ceremony }))).toBeNull();
    const free = (await registrationsOf()).map(({ student_id }) => student_id);
    const next = (["good", "fair", "low"] as const).find((who) => !free.includes(student[who]))!;
    expect(must(await seat(next))).toBe(1);
    expect((await seat("top")).error?.message).toBe("ceremony_full");
    must(await save({ quota: 3 }, "admin"));
    expect(must(await seat("top"))).toBe(3);
  });
  const registrationsOf = async () =>
    must(await server.from("ceremony_registrations").select("id, student_id").eq("ceremony_id", ceremony));

  it("lets one person have only one wisuda", async () => {
    const first = ceremony;
    ceremony = null as unknown as string;
    ceremony = must(await save({}, "admin"));
    expect((await seat("top")).error?.message).toBe("already_registered");
    expect(await codeOf(call("admin").rpc("delete_ceremony", { p_ceremony_id: ceremony }))).toBeNull();
    ceremony = first;
  });

  it("checks in from an hour before, once, and only with a seat", async () => {
    expect((await checkIn("top")).error?.message).toBe("check_in_closed");
    // Everyone with a seat hears about a new time.
    must(await save({ start: HOUR / 2, end: 3 * HOUR, closes: HOUR / 4, quota: 3 }, "admin"));
    expect(await notified("top", "ceremony_changed")).toHaveLength(1);
    expect((await checkIn("other")).error?.message).toBe("not_registered");
    expect(must(await checkIn("top"))[0]).toMatchObject({ is_new: true, seat_number: 3 });
    expect(must(await checkIn("top"))[0]).toMatchObject({ is_new: false, seat_number: 3 });
    expect(await codeOf(call("top").rpc("cancel_ceremony_registration", { p_ceremony_id: ceremony }))).toBe(
      "not_registered",
    );
    expect(await codeOf(call("admin").rpc("delete_ceremony", { p_ceremony_id: ceremony }))).toBe("has_visitors");
    const [row] = (await registrationsOf()).filter(({ student_id }) => student_id === student.top);
    const mark = (who: Name, isPresent: boolean) =>
      codeOf(call(who).rpc("set_ceremony_presence", { p_registration_id: row!.id, p_is_present: isPresent }));
    expect(await mark("top", false)).toBe("not_allowed");
    expect(await mark("admin", false)).toBeNull();
    expect(await codeOf(call("admin").rpc("delete_ceremony", { p_ceremony_id: ceremony }))).toBeNull();
    expect(await notified("top", "ceremony_cancelled")).toHaveLength(1);
  });
});

describe("tracer study", () => {
  const answer = (who: Name, occupation = "working", waiting = "before", relevance = 4) =>
    codeOf(
      call(who).rpc("submit_tracer", {
        p_occupation: occupation,
        p_waiting: waiting,
        p_relevance: relevance,
        p_preparation: 5,
      }),
    );

  it("is for graduates, once, and stores no name with the answer", async () => {
    // The answers have no name, so the ones of this test are found by comparing.
    const before = new Set(must(await server.from("tracer_responses").select("id")).map((row) => row.id));
    try {
      expect(await answer("other")).toBe("not_graduated");
      expect(await answer("top", "resting")).toBe("tracer_incomplete");
      expect(await answer("top", "working", "never")).toBe("tracer_incomplete");
      expect(must(await call("top").rpc("has_answered_tracer"))).toBe(false);
      expect(await answer("top")).toBeNull();
      expect(await answer("top")).toBe("tracer_answered");
      expect(must(await call("top").rpc("has_answered_tracer"))).toBe(true);
      const added = must(await server.from("tracer_responses").select("*")).filter((row) => !before.has(row.id));
      expect(added).toHaveLength(1);
      expect(Object.keys(added[0]!).sort()).toEqual([
        "id",
        "is_demo",
        "occupation",
        "preparation",
        "relevance",
        "waiting",
      ]);
      for (const table of ["tracer_receipts", "tracer_responses"] as const)
        expect((await call("admin").from(table).select("id")).error?.code, table).toBe(DENIED);
      expect(await codeOf(call("advisor").rpc("tracer_results"))).toBe("not_allowed");
      const [totals] = must(await call("admin").rpc("tracer_results"));
      expect(totals!.responses).toBe(before.size + 1);
      // Hidden below five answers.
      expect(totals!.occupations !== null).toBe(before.size + 1 >= 5);
    } finally {
      const rows = must(await server.from("tracer_responses").select("id"));
      const mine = rows.map((row) => row.id).filter((row) => !before.has(row));
      await server.from("tracer_responses").delete().in("id", mine);
    }
  });
});
