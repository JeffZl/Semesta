import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { openSteps } from "@/lib/academic/first-year";

import { TEST_CODE } from "./cleanup";
import { createTestUser, must, server, visitor, type TestUser } from "./helpers";

const DENIED = "42501";
const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const at = (offset: number) => new Date(Date.now() + offset).toISOString();
const tag = randomUUID().slice(0, 8);

const NEW = ["first", "second", "third"] as const;
const STUDENTS = [...NEW, "older", "mentor", "otherMentor"] as const;
type Student = (typeof STUDENTS)[number];
type Name = Student | "advisor" | "stranger" | "parent" | "admin";
const people = {} as Record<Name, TestUser>;
const call = (name: Name) => people[name].client;
const student = Object.fromEntries(STUDENTS.map((name) => [name, randomUUID()])) as Record<Student, string>;
const id = { faculty: randomUUID(), program: randomUUID(), advisor: randomUUID(), stranger: randomUUID() };
const semester = randomUUID();
const krs = randomUUID();
/** Far away from every real year, so nothing here mixes with the demo data. */
const year = 2100 + Math.floor(Math.random() * 90);
/** Two days that are over, one that is running, and one of last year's students. */
const days = { gone: randomUUID(), today: randomUUID(), old: randomUUID() };
let activeBefore: string | undefined;

const codeOf = async (result: PromiseLike<{ error: { message: string } | null }>) =>
  (await result).error?.message ?? null;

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

  const code = `${TEST_CODE}F${tag}`;
  const name = { id: "Uji" };
  const day = (key: keyof typeof days, from: number, to: number) => ({
    id: days[key],
    entry_year: key === "old" ? year - 1 : year,
    title: `${TEST_CODE}${key} ${tag}`,
    starts_at: at(from),
    ends_at: at(to),
    location: "Aula",
  });
  const steps = [
    () => server.from("faculties").insert({ id: id.faculty, code, name }),
    () =>
      server.from("study_programs").insert({
        id: id.program,
        faculty_id: id.faculty,
        code,
        name,
        degree: "S1",
        registration_fee: 1000,
        fee_per_sks: 1,
      }),
    () =>
      server.from("semesters").insert({
        id: semester,
        academic_year: `${year}/${year + 1}`,
        term: "ganjil",
        starts_on: "1930-01-06",
        ends_on: "1930-05-01",
        krs_opens_at: at(-DAY),
        krs_closes_at: at(DAY),
        is_active: true,
      }),
    () =>
      server.from("lecturers").insert(
        (["advisor", "stranger"] as const).map((who, index) => ({
          id: id[who],
          profile_id: people[who].profileId!,
          nidn: `T${tag}${index}`,
          faculty_id: id.faculty,
        })),
      ),
    () =>
      server.from("students").insert(
        STUDENTS.map((who, index) => ({
          id: student[who],
          profile_id: people[who].profileId!,
          nim: `T${tag}${index}`,
          study_program_id: id.program,
          advisor_id: id.advisor,
          entry_year: (NEW as readonly string[]).includes(who) ? year : year - 1,
        })),
      ),
    () =>
      server.from("parent_links").insert({
        parent_profile_id: people.parent.profileId!,
        student_id: student.first,
        relationship: "mother",
      }),
    () =>
      server
        .from("orientation_days")
        .insert([day("gone", -2 * DAY, -2 * DAY + 8 * HOUR), day("today", -HOUR, 8 * HOUR), day("old", -HOUR, HOUR)]),
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(error.message);
  }
}, 60_000);

afterAll(async () => {
  await server.from("semesters").update({ is_active: false }).eq("id", semester);
  if (activeBefore) await server.from("semesters").update({ is_active: true }).eq("id", activeBefore);
  // The shared cleanup does not know these, because nothing leads to them.
  const removed = await Promise.all([
    server
      .from("orientation_days")
      .delete()
      .in("entry_year", [year, year - 1]),
    server.from("orientation_groups").delete().eq("entry_year", year),
    server.from("campus_notes").delete().like("title", `${TEST_CODE}%`).eq("is_demo", false),
    server.from("krs").delete().eq("id", krs),
    server.from("bills").delete().eq("semester_id", semester),
    server.from("student_semesters").delete().eq("semester_id", semester),
  ]);
  for (const { error } of removed) if (error) throw new Error(error.message);
  must(await server.from("semesters").delete().eq("id", semester).select("id"));
});

const checkIn = async (day: string, who: Name) => {
  const { data, error } = await server.rpc("record_orientation_check_in", {
    p_day_id: day,
    p_profile_id: people[who].profileId!,
  });
  return error ? error.message : { isNew: data[0]!.is_new, hasCertificate: data[0]!.has_certificate };
};
const mark = (day: string, who: Student, isPresent: boolean, by: Name = "admin") =>
  codeOf(
    call(by).rpc("set_orientation_presence", {
      p_day_id: day,
      p_student_id: student[who],
      p_is_present: isPresent,
    }),
  );
const stepsOf = async (who: Student) => {
  const row = must(await call(who).rpc("first_steps"))[0]!;
  return openSteps({
    hasPaid: row.has_paid,
    krs: row.krs_status as "approved" | null,
    hasMetAdvisor: row.has_met_advisor,
    hasCard: row.has_card,
    days: row.days,
    attended: row.attended,
  });
};
const certificatesOf = async (who: Name) =>
  must(await call(who).from("orientation_certificates").select("student_id, code"));

describe("who sees the page", () => {
  it("is only for students of the newest year, and admins", async () => {
    const answers = await Promise.all(
      (["first", "older", "advisor", "parent", "admin"] as const).map(async (who) => ({
        who,
        canSee: must(await call(who).rpc("can_see_orientation")),
        rows: must(await call(who).rpc("first_steps")).map((row) => row.student_id),
        days: must(await call(who).from("orientation_days").select("id").in("id", Object.values(days))).length,
        group: must(await call(who).rpc("my_orientation_group")).length,
      })),
    );
    const none = { canSee: false, rows: [], days: 0, group: 0 };
    expect(answers).toEqual([
      { who: "first", canSee: true, rows: [student.first], days: expect.any(Number), group: 0 },
      { who: "older", ...none },
      { who: "advisor", ...none },
      { who: "parent", ...none },
      { who: "admin", canSee: true, rows: expect.arrayContaining(NEW.map((who) => student[who])), days: 3, group: 0 },
    ]);
    expect(answers.at(-1)!.rows).toHaveLength(3);
    expect(answers[0]!.days).toBeGreaterThanOrEqual(2);
  });

  it("shows campus information to the same people only", async () => {
    const title = `${TEST_CODE}Perpustakaan ${tag}`;
    const noteId = must(
      await call("admin").rpc("save_campus_note", {
        p_note_id: null as unknown as string,
        p_kind: "place",
        p_title: title,
        p_body: "Meminjam buku.",
      }),
    );
    const seen = await Promise.all(
      (["first", "older", "advisor", "parent", "admin"] as const).map(
        async (who) => must(await call(who).from("campus_notes").select("id").eq("id", noteId)).length,
      ),
    );
    expect(seen).toEqual([1, 0, 0, 0, 1]);
    expect(await codeOf(call("first").rpc("delete_campus_note", { p_note_id: noteId }))).toBe("not_allowed");
    expect(await codeOf(call("admin").rpc("delete_campus_note", { p_note_id: noteId }))).toBeNull();
    expect(await codeOf(call("admin").rpc("delete_campus_note", { p_note_id: noteId }))).toBe("not_found");
  });

  it("closes the tables and the server functions to everyone", async () => {
    const writes = await Promise.all([
      call("first").from("orientation_attendance").insert({ day_id: days.gone, student_id: student.first }),
      call("first").from("orientation_certificates").insert({ student_id: student.first, code: "ABCDEFGHJKLM" }),
      call("first").from("card_openings").insert({ student_id: student.first }),
      call("admin").from("orientation_attendance").insert({ day_id: days.gone, student_id: student.first }),
      call("first").rpc("record_orientation_check_in", {
        p_day_id: days.today,
        p_profile_id: people.first.profileId!,
      }),
      visitor().rpc("verify_orientation", { p_code: "ABCDEFGHJKLM" }),
      visitor().rpc("first_steps"),
    ]);
    expect(writes.map(({ error }) => error?.code)).toEqual(writes.map(() => DENIED));
    expect(must(await call("first").from("orientation_groups").select("id"))).toEqual([]);
  });

  it("lets only admins change anything", async () => {
    const answers = await Promise.all(
      (["first", "advisor", "parent"] as const).flatMap((who) => [
        mark(days.gone, "first", true, who),
        codeOf(call(who).rpc("delete_orientation_day", { p_day_id: days.today })),
        codeOf(call(who).rpc("fill_orientation_groups")),
        codeOf(
          call(who).rpc("save_orientation_group", {
            p_group_id: null as unknown as string,
            p_mentor_id: student.mentor,
          }),
        ),
      ]),
    );
    expect(answers).toEqual(answers.map(() => "not_allowed"));
  });
});

describe("the checklist", () => {
  it("follows the real data, one step at a time", async () => {
    expect(await stepsOf("first")).toEqual(["fee", "krs", "advisor", "card", "orientation"]);

    const bill = randomUUID();
    must(
      await server
        .from("bills")
        .insert({ id: bill, student_id: student.first, semester_id: semester, kind: "registration", due_at: at(DAY) })
        .select("id"),
    );
    expect(await stepsOf("first")).toContain("fee");
    must(
      await server
        .from("bills")
        .update({ paid_at: at(0) })
        .eq("id", bill)
        .select("id"),
    );
    expect(await stepsOf("first")).toEqual(["krs", "advisor", "card", "orientation"]);

    must(
      await server
        .from("krs")
        .insert({ id: krs, student_id: student.first, semester_id: semester, status: "draft" })
        .select("id"),
    );
    expect(await stepsOf("first")).toContain("krs");
    must(
      await server
        .from("krs")
        .update({ status: "submitted", submitted_at: at(0) })
        .eq("id", krs)
        .select("id"),
    );
    expect(await stepsOf("first")).toContain("krs");
    must(
      await server
        .from("krs")
        .update({ status: "approved", reviewed_at: at(0), reviewed_by: id.advisor })
        .eq("id", krs)
        .select("id"),
    );
    expect(await stepsOf("first")).toEqual(["advisor", "card", "orientation"]);

    // Someone else's message does not count, and neither does a message from the lecturer.
    const say = (from: Name, to: Name) =>
      codeOf(call(from).rpc("send_message", { p_person_id: people[to].profileId!, p_body: "Selamat pagi" }));
    expect(await say("advisor", "first")).toBeNull();
    expect(await stepsOf("first")).toContain("advisor");
    expect(await say("first", "advisor")).toBeNull();
    expect(await stepsOf("first")).toEqual(["card", "orientation"]);

    expect(await codeOf(call("first").rpc("record_card_opening"))).toBeNull();
    expect(await codeOf(call("first").rpc("record_card_opening"))).toBeNull();
    expect(await stepsOf("first")).toEqual(["orientation"]);
    // The others did nothing, and an older student leaves no trace.
    expect(await stepsOf("second")).toHaveLength(5);
    await call("older").rpc("record_card_opening");
    expect(must(await server.from("card_openings").select("id").eq("student_id", student.older))).toEqual([]);
  }, 30_000);
});

describe("check-in and the certificate", () => {
  it("only takes first-year students, during the day", async () => {
    expect(await checkIn(randomUUID(), "first")).toBe("invalid_code");
    expect(await checkIn(days.gone, "first")).toBe("check_in_closed");
    expect(await checkIn(days.old, "first")).toBe("first_years_only");
    for (const who of ["older", "advisor", "admin", "parent"] as const)
      expect(await checkIn(days.today, who)).toBe("first_years_only");
  });

  it("gives no certificate with a missed day", async () => {
    // The second one came to both days, the first one only today.
    expect(await mark(days.gone, "second", true)).toBeNull();
    expect(await certificatesOf("second")).toEqual([]);
    const both = await Promise.all([checkIn(days.today, "second"), checkIn(days.today, "second")]);
    expect(both.map((row) => (typeof row === "string" ? row : row.isNew)).sort()).toEqual([false, true]);
    expect(await checkIn(days.today, "second")).toEqual({ isNew: false, hasCertificate: true });
    expect(await checkIn(days.today, "first")).toEqual({ isNew: true, hasCertificate: false });
    expect(await certificatesOf("first")).toEqual([]);
    expect(await certificatesOf("second")).toHaveLength(1);
    expect(await stepsOf("first")).toEqual(["orientation"]);
    expect(await stepsOf("second")).not.toContain("orientation");
    const told = must(
      await server
        .from("notifications")
        .select("id")
        .eq("profile_id", people.second.profileId!)
        .eq("message_key", "orientation_certificate"),
    );
    expect(told).toHaveLength(1);
  });

  it("shows a certificate to its owner, the dosen wali, and admins, and to everyone with the code", async () => {
    const code = (await certificatesOf("second"))[0]!.code;
    const seen = await Promise.all(
      (["first", "older", "stranger", "parent", "advisor", "admin"] as const).map(async (who) =>
        (await certificatesOf(who)).some((row) => row.student_id === student.second),
      ),
    );
    expect(seen).toEqual([false, false, false, false, true, true]);
    expect(must(await server.rpc("verify_orientation", { p_code: code }))[0]).toMatchObject({
      full_name: "Test student",
      degree: "S1",
      entry_year: year,
    });
    expect(must(await server.rpc("verify_orientation", { p_code: "ABCDEFGHJKLM" }))).toEqual([]);
  });

  it("adds 15 activity points with a certificate, and takes both back after a correction", async () => {
    const points = async () =>
      must(await call("second").rpc("graduation_progress", { p_student_id: student.second }))[0]!.points;
    expect(await points()).toBe(15);
    expect(await mark(days.gone, "second", false)).toBeNull();
    expect(await certificatesOf("second")).toEqual([]);
    expect(await points()).toBe(0);
    expect(await mark(days.gone, "second", true)).toBeNull();
    expect(await certificatesOf("second")).toHaveLength(1);
    const logged = must(
      await server.from("audit_logs").select("id").eq("action", "orientation_presence").eq("entity_id", days.gone),
    );
    expect(logged).toHaveLength(3);
  });
});

describe("days and groups", () => {
  const save = (dayId: string | null, change: Record<string, string> = {}) =>
    call("admin").rpc("save_orientation_day", {
      p_day_id: dayId as string,
      p_title: `${TEST_CODE}today ${tag}`,
      p_starts_at: at(-HOUR),
      p_ends_at: at(8 * HOUR),
      p_location: "Aula",
      p_bring: "",
      p_wear: "",
      ...change,
    });

  it("checks a day, and tells everyone when it moves", async () => {
    expect(await codeOf(save(days.today, { p_title: " " }))).toBe("title_required");
    expect(await codeOf(save(days.today, { p_location: "" }))).toBe("location_required");
    expect(await codeOf(save(days.today, { p_ends_at: at(-2 * HOUR) }))).toBe("invalid_dates");
    expect(await codeOf(save(days.gone))).toBe("day_over");
    // Someone has the certificate already, and would have missed a new day.
    expect(await codeOf(save(null))).toBe("certificates_issued");
    expect(await codeOf(call("admin").rpc("delete_orientation_day", { p_day_id: days.today }))).toBe("has_visitors");

    expect(await codeOf(save(days.today, { p_location: "Lapangan" }))).toBeNull();
    const told = must(
      await server
        .from("notifications")
        .select("profile_id")
        .eq("message_key", "orientation_changed")
        .in(
          "profile_id",
          Object.values(people).map(({ profileId }) => profileId!),
        ),
    );
    expect(told.map((row) => row.profile_id).sort()).toEqual(NEW.map((who) => people[who].profileId!).sort());
  });

  it("puts everyone in the smallest group, led by an older student", async () => {
    const lead = (who: Student, groupId: string | null = null) =>
      call("admin").rpc("save_orientation_group", { p_group_id: groupId as string, p_mentor_id: student[who] });
    const place = (who: Student, groupId: string) =>
      codeOf(call("admin").rpc("place_first_year", { p_student_id: student[who], p_group_id: groupId }));

    expect(await codeOf(call("admin").rpc("fill_orientation_groups"))).toBe("no_groups");
    expect(await codeOf(lead("first"))).toBe("mentor_not_allowed");
    const one = must(await lead("mentor"));
    expect(await codeOf(lead("mentor"))).toBe("mentor_taken");
    const two = must(await lead("otherMentor"));
    expect(await place("older", one)).toBe("first_years_only");
    expect(await place("first", randomUUID())).toBe("group_required");
    expect(await place("first", one)).toBeNull();
    expect(must(await call("admin").rpc("fill_orientation_groups"))).toBe(2);
    expect(await codeOf(call("admin").rpc("delete_orientation_group", { p_group_id: one }))).toBe("group_not_empty");

    const own = must(await call("first").rpc("my_orientation_group"))[0]!;
    expect(own).toMatchObject({ number: 1, mentor_name: "Test student" });
    // A member sees names and study programs, never a NIM.
    expect(own.members).toHaveLength(2);
    expect(Object.keys((own.members as object[])[0]!).sort()).toEqual(["name", "program"]);
    expect(must(await call("mentor").rpc("my_orientation_group"))).toEqual([]);

    const rows = must(await server.from("orientation_members").select("student_id").eq("group_id", two));
    expect(rows).toHaveLength(1);
    const moved = NEW.find((who) => student[who] === rows[0]!.student_id)!;
    expect(await place(moved, one)).toBeNull();
    expect(await codeOf(call("admin").rpc("delete_orientation_group", { p_group_id: two }))).toBeNull();
  });
});
