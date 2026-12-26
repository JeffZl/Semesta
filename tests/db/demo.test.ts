import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import accounts from "@/lib/demo/accounts.json";
import { buildDemoData, type DemoData } from "@/lib/demo/build";
import type { DemoAccounts } from "@/lib/demo/learning";
import { isPeriod, type Period } from "@/lib/demo/periods";

import { createTestUser, must, removeTestUsers, server, visitor } from "./helpers";

const DENIED = "42501";
const HOUR = 60 * 60 * 1000;

let people: DemoAccounts;
let periodBefore: Period;

const build = (period: Period, seed: number) => buildDemoData({ now: new Date(), period, seed, accounts: people });
const replace = (data: Partial<DemoData>, period: Period) =>
  server.rpc("replace_demo_data", { p_payload: data, p_period: period });
const count = async (table: keyof DemoData) => {
  const {
    count: total,
    error,
    status,
  } = await server.from(table).select("id", { count: "exact", head: true }).eq("is_demo", true);
  // The answer to a count has no body, so the status is all there is to know about an error.
  if (error) throw new Error(`${table}: ${status} ${error.message}`);
  return total;
};
const startLive = () =>
  server.rpc("start_live_class", { p_lecturer_profile_id: people.lecturer, p_student_profile_id: people.student });

beforeAll(async () => {
  const rows = must(await server.from("profiles").select("id, email").eq("is_demo_account", true));
  const profileOf = (key: string) => rows.find((row) => row.email === accounts.find((a) => a.key === key)!.email)!.id;
  people = {
    student: profileOf("student"),
    freshman: profileOf("freshman"),
    finalStudent: profileOf("finalStudent"),
    graduate: profileOf("graduate"),
    lecturer: profileOf("lecturer"),
    parent: profileOf("parent"),
    admin: profileOf("admin"),
  };
  const state = must(await server.from("demo_state").select("period").single());
  periodBefore = isPeriod(state.period) ? state.period : "normal";
});

// Leaves the development project with fresh data for the period it had.
afterAll(async () => {
  await replace(build(periodBefore, Date.now()), periodBefore);
  await removeTestUsers();
}, 60_000);

/** The cloud database sometimes pauses. It stops a replacement itself after 45 seconds, and a test does up to two. */
const REPLACE_MS = 100_000;

describe("replace_demo_data", { timeout: REPLACE_MS }, () => {
  it("replaces everything, keeps the logins, and remembers the period", async () => {
    for (const [seed, period] of [
      [1, "krs"],
      [2, "antara"],
    ] as const) {
      const data = build(period, seed);
      const { error } = await replace(data, period);
      expect(error).toBeNull();
      expect(data.students).toHaveLength(99);
      // Ten at a time: one by one takes longer than the replacing itself, and all at once is too much for the cloud.
      const tables = [
        "students",
        "class_sessions",
        "enrollments",
        "grades",
        "krs",
        "krs_items",
        "class_waitlist",
        "mbkm",
        "mbkm_courses",
        "bill_installments",
        "scholarships",
        "scholarship_applications",
        "relief_requests",
        "course_plans",
        "materials",
        "material_views",
        "assignments",
        "submissions",
        "submission_reviews",
        "class_syllabi",
        "session_plans",
        "session_journals",
        "rubric_criteria",
        "rubric_scores",
        "project_groups",
        "project_group_members",
        "group_tasks",
        "discussion_posts",
        "conversations",
        "messages",
        "attendance_windows",
        "attendance",
        "leave_requests",
        "exam_seats",
        "service_requests",
        "grade_appeals",
        "consultation_slots",
        "announcements",
        "notifications",
        "evaluation_receipts",
        "evaluation_responses",
        "activity_claims",
        "graduation_clearances",
        "graduation_periods",
        "graduation_registrations",
        "ceremonies",
        "ceremony_registrations",
        "tracer_receipts",
        "tracer_responses",
        "assistant_vacancies",
        "assistant_applications",
        "assistant_hours",
        "orientation_days",
        "orientation_groups",
        "orientation_members",
        "orientation_attendance",
        "orientation_certificates",
        "card_openings",
        "campus_notes",
        "audit_logs",
      ] as const;
      const saved: [string, number | null][] = [];
      for (let start = 0; start < tables.length; start += 10) {
        const some = tables.slice(start, start + 10);
        saved.push(
          ...(await Promise.all(
            some.map(async (table): Promise<[string, number | null]> => [table, await count(table)]),
          )),
        );
      }
      expect(saved).toEqual(tables.map((table) => [table, data[table].length]));
    }
    const state = must(await server.from("demo_state").select("*").single());
    expect(state.period).toBe("antara");
    expect(Date.now() - Date.parse(state.generated_at!)).toBeLessThan(60_000);
    const emails = accounts.map((account) => account.email);
    expect(must(await server.from("profiles").select("id").in("email", emails))).toHaveLength(7);
  });

  it("keeps the old data when the new set is incomplete or broken", async () => {
    const before = must(await server.from("students").select("id").eq("is_demo", true).order("id"));
    const data = build("normal", 3);

    expect((await replace({ ...data, classes: [] }, "normal")).error?.message).toBe("incomplete_demo_data");
    const broken = { ...data, enrollments: [{ ...data.enrollments[0]!, student_id: randomUUID() }] };
    expect((await replace(broken, "normal")).error?.message).toBe("real_rows_in_the_way");

    expect(must(await server.from("students").select("id").eq("is_demo", true).order("id"))).toEqual(before);
    expect(must(await server.from("demo_state").select("period").single()).period).toBe("antara");
  });

  it("stops when a real row depends on demo data", async () => {
    const [program] = must(await server.from("study_programs").select("id").eq("is_demo", true).limit(1));
    const course = {
      study_program_id: program!.id,
      code: `T${randomUUID()}`,
      name: { id: "Nyata" },
      sks: 2,
      recommended_semester: 1,
    };
    const { id } = must(await server.from("courses").insert(course).select("id").single());
    try {
      expect((await replace(build("normal", 4), "normal")).error?.message).toBe("real_rows_in_the_way");
      expect(await count("students")).toBe(99);
    } finally {
      must(await server.from("courses").delete().eq("id", id).select("id"));
    }
  });

  it("removes what visitors added", async () => {
    const admin = await createTestUser("admin", { isDemoAccount: true });
    const code = `V${randomUUID()}`;
    must(
      await admin.client
        .from("faculties")
        .insert({ code, name: { id: "Pengunjung" } })
        .select("id"),
    );
    expect((await replace(build("normal", 5), "normal")).error).toBeNull();
    expect(must(await server.from("faculties").select("id").eq("code", code))).toEqual([]);
  });

  it("removes what visitors wrote, and keeps the owner's switch", async () => {
    const [enrolled] = must(
      await server
        .from("enrollments")
        .select("class_id, student_id, classes!inner(semesters!inner(is_active))")
        .eq("classes.semesters.is_active", true)
        .limit(1),
    );
    const guest = await createTestUser("student", { isDemoAccount: true });
    const own = must(await server.from("students").select("*").eq("id", enrolled!.student_id).single());
    const row = { ...own, id: randomUUID(), profile_id: guest.profileId!, nim: `V${Date.now()}` };
    must(await server.from("students").insert(row).select("id"));
    const seat = { class_id: enrolled!.class_id, student_id: row.id, is_demo: true };
    must(await server.from("enrollments").insert(seat).select("id"));
    const words = `Tulisan pengunjung ${randomUUID()}`;
    must(await guest.client.rpc("ask_question", { p_class_id: seat.class_id, p_title: words, p_body: words }));
    const { error } = await guest.client.rpc("send_message", { p_person_id: own.profile_id, p_body: words });
    expect(error).toBeNull();
    const saved = () =>
      Promise.all([
        server.from("discussion_posts").select("id").eq("body", words),
        server.from("messages").select("id").eq("body", words),
        server.from("posting_log").select("id").eq("profile_id", guest.profileId!),
      ]).then((all) => all.map((one) => must(one).length));
    expect(await saved()).toEqual([1, 1, 2]);

    must(await server.from("demo_state").update({ is_posting_stopped: true }).eq("is_only_row", true).select("id"));
    try {
      expect((await replace(build("normal", 6), "normal")).error).toBeNull();
      expect(await saved()).toEqual([0, 0, 0]);
      const state = must(await server.from("demo_state").select("is_posting_stopped").single());
      expect(state.is_posting_stopped).toBe(true);
    } finally {
      must(await server.from("demo_state").update({ is_posting_stopped: false }).eq("is_only_row", true).select("id"));
    }
  });
});

describe("start_live_class", () => {
  it("starts one class that is live now, and returns the same one while it runs", async () => {
    const first = must(await startLive());
    expect(must(await startLive())).toBe(first);

    const session = must(
      await server.from("class_sessions").select("*, classes(section, lecturers(profile_id))").eq("id", first).single(),
    );
    expect(Date.parse(session.starts_at)).toBeLessThanOrEqual(Date.now());
    expect(Date.parse(session.ends_at)).toBeGreaterThan(Date.now() + HOUR);
    expect(session.classes.lecturers.profile_id).toBe(people.lecturer);

    const enrolled = must(
      await server.from("enrollments").select("students(profile_id)").eq("class_id", session.class_id),
    );
    expect(enrolled.map((row) => row.students.profile_id)).toContain(people.student);
  });

  it("replaces the class after it has ended", async () => {
    const first = must(await startLive());
    const over = {
      starts_at: new Date(Date.now() - 2 * HOUR).toISOString(),
      ends_at: new Date(Date.now() - HOUR).toISOString(),
    };
    must(await server.from("class_sessions").update(over).eq("id", first).select("id"));
    const second = must(await startLive());
    expect(second).not.toBe(first);
    expect(must(await server.from("classes").select("id").eq("section", "LIVE"))).toHaveLength(1);
  });
});

describe("who may call the demo functions", () => {
  it("nobody but the server, not even an admin", async () => {
    const admin = await createTestUser("admin");
    for (const client of [admin.client, visitor()]) {
      const replaced = await client.rpc("replace_demo_data", { p_payload: {}, p_period: "normal" });
      const started = await client.rpc("start_live_class", {
        p_lecturer_profile_id: people.lecturer,
        p_student_profile_id: people.student,
      });
      expect(replaced.error?.code).toBe(DENIED);
      expect(started.error?.code).toBe(DENIED);
    }
    expect(
      (await admin.client.rpc("notify_class", { p_class_id: randomUUID(), p_message_key: "x", p_params: {} })).error
        ?.code,
    ).toBe(DENIED);
  });
});

// Here and not in admin.test.ts, because the files run side by side and the demo data needs its active semester.
describe("activate_semester", () => {
  it("keeps exactly one active semester", async () => {
    const admin = await createTestUser("admin");
    const semesters = must(await server.from("semesters").select("id, is_active").eq("is_demo", true));
    const before = semesters.find((row) => row.is_active)!;
    const other = semesters.find((row) => !row.is_active)!;
    const active = async () => must(await server.from("semesters").select("id").eq("is_active", true));

    expect((await admin.client.rpc("activate_semester", { p_semester_id: other.id })).error).toBeNull();
    expect(await active()).toEqual([{ id: other.id }]);
    const unknown = await admin.client.rpc("activate_semester", { p_semester_id: randomUUID() });
    expect(unknown.error?.message).toBe("not_found");
    expect(await active()).toEqual([{ id: other.id }]);
    expect((await admin.client.rpc("activate_semester", { p_semester_id: before.id })).error).toBeNull();
    expect(await active()).toEqual([{ id: before.id }]);
  });
});
