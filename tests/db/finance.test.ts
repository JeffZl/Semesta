import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { TEST_CODE } from "./cleanup";
import { createTestUser, must, server, visitor, type TestUser } from "./helpers";

const DENIED = "42501";
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const at = (offset: number) => new Date(Date.now() + offset).toISOString();
const tag = randomUUID().slice(0, 8);
const SECRET = `rahasia-${tag}`;
const FEE = 1_000_000;
const PER_SKS = 100_000;

const id = {
  faculty: randomUUID(),
  program: randomUUID(),
  past: randomUUID(),
  now: randomUUID(),
  course: randomUUID(),
  oldCourse: randomUUID(),
  openCourse: randomUUID(),
  class: randomUUID(),
  oldClass: randomUUID(),
  /** Nobody takes it yet, so it can be chosen in a KRS. */
  openClass: randomUUID(),
  assignment: randomUUID(),
  submission: randomUUID(),
  advisor: randomUUID(),
  child: randomUUID(),
  other: randomUUID(),
};
const sessions = Array.from({ length: 4 }, (_, index) => ({
  id: randomUUID(),
  class_id: id.class,
  number: index + 1,
  type: "lecture" as const,
  starts_at: at(-(20 - index) * DAY),
  ends_at: at(-(20 - index) * DAY + 2 * HOUR),
  mode: "online" as const,
  meeting_url: `https://meet.example.com/${SECRET}`,
}));

let child: TestUser;
let other: TestUser;
let parent: TestUser;
let stranger: TestUser;
let advisor: TestUser;
let admin: TestUser;
let activeBefore: string | undefined;

type Step = () => PromiseLike<{ error: { message: string } | null }>;
async function run(steps: Step[]) {
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(error.message);
  }
}

beforeAll(async () => {
  const roles = ["student", "student", "parent", "parent", "lecturer", "admin"] as const;
  [child, other, parent, stranger, advisor, admin] = (await Promise.all(roles.map((role) => createTestUser(role)))) as [
    TestUser,
    TestUser,
    TestUser,
    TestUser,
    TestUser,
    TestUser,
  ];
  activeBefore = must(await server.from("semesters").select("id").eq("is_active", true))[0]?.id;
  if (activeBefore) await server.from("semesters").update({ is_active: false }).eq("id", activeBefore);

  const code = `${TEST_CODE}F${tag}`;
  const year = 2100 + Math.floor(Math.random() * 7000);
  const semester = { academic_year: `${year}/${year + 1}`, krs_opens_at: at(-HOUR), krs_closes_at: at(HOUR) };
  const enrolled = { current: randomUUID(), old: randomUUID() };
  await run([
    () => server.from("faculties").insert({ id: id.faculty, code, name: { id: "Fakultas" } }),
    () =>
      server.from("study_programs").insert({
        id: id.program,
        faculty_id: id.faculty,
        code,
        name: { id: "Prodi" },
        degree: "S1",
        registration_fee: FEE,
        fee_per_sks: PER_SKS,
      }),
    () =>
      server.from("semesters").insert([
        { ...semester, id: id.past, term: "ganjil", starts_on: "2100-01-04", ends_on: "2100-05-01", is_active: false },
        { ...semester, id: id.now, term: "genap", starts_on: "2100-07-05", ends_on: "2100-11-01", is_active: true },
      ]),
    () =>
      server.from("courses").insert(
        [id.course, id.oldCourse, id.openCourse].map((row, index) => ({
          id: row,
          study_program_id: id.program,
          code: `${code}-${index}`,
          name: { id: "Uji" },
          sks: 3,
          recommended_semester: 1,
        })),
      ),
    () =>
      server
        .from("lecturers")
        .insert({ id: id.advisor, profile_id: advisor.profileId!, nidn: `F${tag}`, faculty_id: id.faculty }),
    () =>
      server.from("students").insert(
        [
          { id: id.child, profile_id: child.profileId! },
          { id: id.other, profile_id: other.profileId! },
        ].map((row, index) => ({
          ...row,
          nim: `F${tag}${index}`,
          study_program_id: id.program,
          advisor_id: id.advisor,
          entry_year: 2099,
        })),
      ),
    () =>
      server
        .from("parent_links")
        .insert({ parent_profile_id: parent.profileId!, student_id: id.child, relationship: "mother" }),
    () =>
      server.from("classes").insert([
        { id: id.class, course_id: id.course, semester_id: id.now, lecturer_id: id.advisor, section: "A", capacity: 9 },
        {
          id: id.oldClass,
          course_id: id.oldCourse,
          semester_id: id.past,
          lecturer_id: id.advisor,
          section: "A",
          capacity: 9,
        },
      ]),
    () =>
      server.from("classes").insert({
        id: id.openClass,
        course_id: id.openCourse,
        semester_id: id.now,
        lecturer_id: id.advisor,
        section: "A",
        capacity: 9,
      }),
    () =>
      server
        .from("class_meetings")
        .insert({ class_id: id.openClass, weekday: 3, start_time: "08:00", end_time: "10:00", room: "R" }),
    () => server.from("class_sessions").insert(sessions),
    () =>
      server.from("enrollments").insert([
        { id: enrolled.current, student_id: id.child, class_id: id.class },
        { id: enrolled.old, student_id: id.child, class_id: id.oldClass },
        { id: randomUUID(), student_id: id.other, class_id: id.class },
      ]),
    // Neither class is published yet.
    () =>
      server.from("grades").insert(
        [enrolled.current, enrolled.old].map((row) => ({
          enrollment_id: row,
          final_score: 90,
          letter: "A",
          points: 4,
        })),
      ),
    () =>
      server
        .from("materials")
        .insert({ session_id: sessions[0]!.id, title: SECRET, url: "https://example.com", is_published: true }),
    () =>
      server.from("assignments").insert({
        id: id.assignment,
        class_id: id.class,
        title: SECRET,
        instructions: SECRET,
        due_at: at(-DAY),
        scores_published_at: at(-HOUR),
      }),
    () =>
      server.from("submissions").insert({
        id: id.submission,
        assignment_id: id.assignment,
        student_id: id.child,
        file_path: "seed/tugas-contoh.pdf",
      }),
    () => server.from("submission_reviews").insert({ submission_id: id.submission, score: 80, feedback: SECRET }),
    () =>
      server.from("leave_requests").insert({
        session_id: sessions[3]!.id,
        student_id: id.child,
        reason: SECRET,
        file_path: "seed/surat-contoh.pdf",
      }),
    () =>
      server.from("theses").insert({
        student_id: id.child,
        title: SECRET,
        abstract: SECRET,
        note: SECRET,
        status: "returned",
        preferred_supervisor_id: id.advisor,
      }),
  ]);
});

afterAll(async () => {
  await server.from("semesters").update({ is_active: false }).eq("id", id.now);
  if (activeBefore) await server.from("semesters").update({ is_active: true }).eq("id", activeBefore);
});

const both = [id.child, id.other];
beforeEach(async () => {
  await run([() => server.from("krs_items").delete().in("class_id", [id.class, id.openClass])]);
  const results = await Promise.all([
    server.from("krs").delete().in("student_id", both),
    server.from("enrollments").delete().eq("class_id", id.openClass),
    server.from("bills").delete().in("student_id", both),
    server.from("student_semesters").delete().in("student_id", both),
    server.from("scholarship_applications").delete().in("student_id", both),
    server.from("students").update({ status: "active" }).in("id", both),
    server.from("attendance").delete().in("student_id", both),
    server
      .from("notifications")
      .delete()
      .in("profile_id", [child.profileId!, other.profileId!, parent.profileId!, stranger.profileId!]),
  ]);
  for (const { error } of results) if (error) throw new Error(error.message);
});

type BillInput = { student?: string; semester?: string; kind?: "registration" | "sks"; due?: number; isPaid?: boolean };
async function bill({
  student = id.child,
  semester = id.now,
  kind = "registration",
  due = DAY,
  isPaid,
}: BillInput = {}) {
  const billId = randomUUID();
  await run([
    () =>
      server.from("bills").insert({
        id: billId,
        student_id: student,
        semester_id: semester,
        kind,
        due_at: at(due),
        paid_at: isPaid ? at(-HOUR) : null,
      }),
    () => server.from("bill_items").insert({ bill_id: billId, kind, amount: FEE }),
  ]);
  return billId;
}
const number = (user: TestUser, billId: string, bank = "A") =>
  user.client.rpc("create_virtual_account", { p_bill_id: billId, p_bank_code: bank });
const pay = (accountId: string, user: TestUser) =>
  server.rpc("simulate_payment", { p_virtual_account_id: accountId, p_profile_id: user.profileId! });
const told = async (user: TestUser) =>
  must(await user.client.from("notifications").select("message_key, params, href").order("message_key"));

describe("what a parent can read", () => {
  it("is only the own child, never another student", async () => {
    expect(must(await parent.client.rpc("my_children")).map((row) => row.student_id)).toEqual([id.child]);
    expect(must(await stranger.client.rpc("my_children"))).toEqual([]);
    const reads = (user: TestUser, student: string) =>
      Promise.all([
        user.client.rpc("student_identity", { p_student_id: student }),
        user.client.rpc("student_record", { p_student_id: student }),
        user.client.rpc("status_history", { p_student_id: student }),
        user.client.rpc("graduation_progress", { p_student_id: student }),
        user.client.rpc("thesis_in_progress", { p_student_id: student }),
        user.client.rpc("child_sessions", { p_student_id: student }),
      ]);
    for (const { error } of await reads(parent, id.child)) expect(error).toBeNull();
    for (const [user, student] of [
      [parent, id.other],
      [stranger, id.child],
    ] as const) {
      const codes = (await reads(user, student)).map(({ error }) => error?.message);
      expect(codes).toEqual(codes.map(() => "not_allowed"));
    }
  });

  it("covers the bills, status, and links of the own child only", async () => {
    await bill();
    await bill({ student: id.other });
    await run([
      () =>
        server
          .from("student_semesters")
          .insert(both.map((student) => ({ student_id: student, semester_id: id.now, status: "active" as const }))),
    ]);
    const read = async (user: TestUser) =>
      Promise.all(
        (["bills", "student_semesters", "parent_links"] as const).map(async (table) =>
          must(await user.client.from(table).select("student_id")).map((row) => row.student_id),
        ),
      );
    expect(await read(parent)).toEqual([[id.child], [id.child], [id.child]]);
    expect(await read(stranger)).toEqual([[], [], []]);
    expect(must(await parent.client.from("bill_items").select("id"))).toHaveLength(1);
    // The advisor follows the status, but money is not their business.
    expect((await read(advisor)).map((rows) => rows.length)).toEqual([0, 2, 0]);
  });

  it("never includes a hidden field", async () => {
    const tables = [
      "class_sessions",
      "materials",
      "assignments",
      "submissions",
      "submission_reviews",
      "class_syllabi",
      "session_plans",
      "rubric_criteria",
      "rubric_scores",
      "project_groups",
      "project_group_members",
      "group_tasks",
      "discussion_posts",
      "conversations",
      "messages",
      "posting_log",
      "service_requests",
      "grade_appeals",
      "consultation_slots",
      "leave_requests",
      "attendance",
      "enrollments",
      "grades",
      "krs",
      "krs_items",
      "theses",
      "thesis_guidance_logs",
      "thesis_defenses",
      "thesis_scores",
      "exam_seats",
      "students",
      "audit_logs",
      "file_uploads",
      "scholarships",
      "scholarship_applications",
      "relief_requests",
    ] as const;
    for (const table of tables) {
      const { data, error } = await parent.client.from(table).select("id").limit(1);
      expect(error ? error.code : data, table).toEqual(error ? DENIED : []);
    }
    const answers = await Promise.all([
      parent.client.rpc("child_sessions", { p_student_id: id.child }),
      parent.client.rpc("student_record", { p_student_id: id.child }),
      parent.client.rpc("student_identity", { p_student_id: id.child }),
      parent.client.rpc("graduation_progress", { p_student_id: id.child }),
      parent.client.rpc("status_history", { p_student_id: id.child }),
    ]);
    for (const { error } of answers) expect(error).toBeNull();
    const found = JSON.stringify(answers.map(({ data }) => data));
    expect(must(answers[0])).toHaveLength(sessions.length);
    expect(found).not.toContain(SECRET);
    expect(found).not.toContain("meeting_url");
    expect((await parent.client.rpc("thesis_overview", {})).data ?? []).toEqual([]);
  });

  it("shows grades only after they are published, and says so", async () => {
    const record = async () => must(await parent.client.rpc("student_record", { p_student_id: id.child }));
    expect(await record()).toEqual([]);
    const publish = (moment: string | null) =>
      server.from("classes").update({ grades_published_at: moment }).eq("id", id.oldClass);
    try {
      await run([() => publish(at(-1000))]);
      expect(await record()).toHaveLength(1);
      expect(await told(parent)).toEqual([
        {
          message_key: "child_grades_published",
          params: { course: { id: "Uji" }, student: "Test student" },
          href: `/parent/grades?child=${id.child}`,
        },
      ]);
      expect(await told(stranger)).toEqual([]);
    } finally {
      await run([() => publish(null)]);
    }
  });

  it("includes a warning from the second absence", async () => {
    const miss = (index: number) =>
      run([
        () =>
          server.from("attendance").insert({
            session_id: sessions[index]!.id,
            student_id: id.child,
            status: "absent",
            method: "manual",
          }),
      ]);
    await miss(0);
    expect(await told(parent)).toEqual([]);
    await miss(1);
    expect(await told(parent)).toMatchObject([
      { message_key: "child_absences", params: { number: 2 }, href: `/parent/attendance?child=${id.child}` },
    ]);
  });
});

describe("what a parent can do", () => {
  it("is nothing on behalf of the student", async () => {
    const { client } = parent;
    const attempts = await Promise.all([
      client.rpc("save_krs_draft", { p_class_ids: [id.class] }),
      client.rpc("submit_assignment", { p_assignment_id: id.assignment, p_upload_id: randomUUID() }),
      client.rpc("request_leave", { p_session_id: sessions[0]!.id, p_reason: "Uji", p_upload_id: randomUUID() }),
      client.rpc("set_student_status", { p_student_id: id.child, p_status: "on_leave", p_reason: "Uji" }),
      client.rpc("link_parent", {
        p_student_id: id.other,
        p_relationship: "mother",
        p_parent_profile_id: parent.profileId!,
      }),
      client.from("parent_links").insert({
        parent_profile_id: parent.profileId!,
        student_id: id.other,
        relationship: "mother",
      }),
      client
        .from("bills")
        .update({ paid_at: at(0) })
        .eq("student_id", id.child),
    ]);
    for (const [index, { error }] of attempts.entries()) expect(error, String(index)).not.toBeNull();
    expect(must(await server.from("parent_links").select("id").eq("student_id", id.other))).toEqual([]);
  });
});

describe("dummy virtual accounts", () => {
  it("are for the student and a linked parent only", async () => {
    const billId = await bill();
    for (const user of [child, parent]) expect((await number(user, billId)).error).toBeNull();
    for (const user of [other, stranger, advisor, admin]) {
      expect((await number(user, billId)).error?.message).toBe("not_allowed");
    }
    expect((await visitor().rpc("create_virtual_account", { p_bill_id: billId, p_bank_code: "A" })).error?.code).toBe(
      DENIED,
    );
    expect((await number(child, billId, "C")).error?.message).toBe("bank_required");
  });

  it("start with 0000, last 24 hours, and are replaced by another bank", async () => {
    const billId = await bill();
    const first = must(await number(child, billId));
    expect(must(await number(parent, billId))).toBe(first);
    const second = must(await number(child, billId, "B"));
    expect(second).not.toBe(first);
    const rows = must(
      await parent.client.from("virtual_accounts").select("id, number, expires_at, replaced_at").eq("bill_id", billId),
    );
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.number).toMatch(/^0000\d{12}$/);
      expect(Math.abs(Date.parse(row.expires_at) - Date.now() - DAY)).toBeLessThan(5 * 60_000);
      expect(row.replaced_at === null).toBe(row.id === second);
    }
    expect((await pay(first, child)).error?.message).toBe("number_expired");
    expect((await pay(second, child)).error).toBeNull();
  });

  it("stop working after 24 hours, and can then be replaced", async () => {
    const billId = await bill();
    const old = must(await number(child, billId));
    await run([
      () =>
        server
          .from("virtual_accounts")
          .update({ expires_at: at(-1000) })
          .eq("id", old),
    ]);
    expect((await pay(old, child)).error?.message).toBe("number_expired");
    const fresh = must(await number(child, billId));
    expect(fresh).not.toBe(old);
    expect((await pay(fresh, child)).error).toBeNull();
  });
});

describe("simulated payments", () => {
  it("pay once, however often the button is pressed", async () => {
    const billId = await bill();
    const account = must(await number(parent, billId));
    const results = await Promise.all([pay(account, parent), pay(account, child), pay(account, parent)]);
    const payments = results.map((result) => must(result));
    expect(new Set(payments).size).toBe(1);
    expect(must(await pay(account, parent))).toBe(payments[0]);
    const rows = must(await server.from("payments").select("id, amount, receipt_number").eq("bill_id", billId));
    expect(rows).toEqual([{ id: payments[0], amount: FEE, receipt_number: expect.stringMatching(/^KW-\d{8}-\w{8}$/) }]);
    expect(must(await child.client.from("bills").select("paid_at").eq("id", billId).single()).paid_at).not.toBeNull();
    expect((await number(child, billId)).error?.message).toBe("already_paid");
  });

  it("are only for the family, and only through the server", async () => {
    const account = must(await number(child, await bill()));
    for (const user of [other, stranger, advisor, admin]) {
      expect((await pay(account, user)).error?.message).toBe("not_allowed");
    }
    for (const user of [child, parent, admin]) {
      const direct = await user.client.rpc("simulate_payment", {
        p_virtual_account_id: account,
        p_profile_id: user.profileId!,
      });
      expect(direct.error?.code).toBe(DENIED);
    }
    expect(must(await server.from("payments").select("id").eq("virtual_account_id", account))).toEqual([]);
  });
});

describe("the KRS", () => {
  const draft = async (user = child) => must(await user.client.rpc("save_krs_draft", { p_class_ids: [id.openClass] }));
  const submit = (krsId: string, user = child) => user.client.rpc("submit_krs", { p_krs_id: krsId });

  it("waits for the registration fee and for overdue bills", async () => {
    const krsId = await draft();
    expect((await submit(krsId)).error?.message).toBe("registration_unpaid");
    const fee = await bill();
    expect((await submit(krsId)).error?.message).toBe("registration_unpaid");
    must(await pay(must(await number(child, fee)), child));
    const late = await bill({ semester: id.past, kind: "sks", due: -DAY });
    expect((await submit(krsId)).error?.message).toBe("bill_overdue");
    // Everything else stays open.
    expect(must(await child.client.from("materials").select("id")).length).toBe(1);
    must(await pay(must(await number(parent, late)), parent));
    expect((await submit(krsId)).error).toBeNull();
  });

  it("sets Aktif on approval, and brings the bill for the SKS", async () => {
    await bill({ isPaid: true });
    await run([() => server.from("students").update({ status: "inactive" }).eq("id", id.child)]);
    const krsId = must(
      await server
        .from("krs")
        .insert({ student_id: id.child, semester_id: id.now, status: "submitted", submitted_at: at(0) })
        .select("id")
        .single(),
    ).id;
    await run([
      () => server.from("krs_items").insert({ krs_id: krsId, class_id: id.openClass }),
      () => server.from("notifications").delete().in("profile_id", [child.profileId!, parent.profileId!]),
      () => advisor.client.rpc("review_krs", { p_krs_id: krsId, p_decision: "approved", p_note: "" }),
    ]);
    expect(must(await server.from("students").select("status").eq("id", id.child).single()).status).toBe("active");
    expect(must(await child.client.from("student_semesters").select("semester_id, status"))).toEqual([
      { semester_id: id.now, status: "active" },
    ]);
    const items = must(
      await child.client.from("bills").select("kind, paid_at, bill_items(kind, quantity, amount)").eq("kind", "sks"),
    );
    expect(items).toEqual([
      { kind: "sks", paid_at: null, bill_items: [{ kind: "sks", quantity: 3, amount: 3 * PER_SKS }] },
    ]);
    expect((await told(child)).map((row) => row.message_key)).toEqual(["bill_issued", "krs_approved"]);
    expect((await told(parent)).map((row) => row.message_key)).toEqual(["child_bill_issued"]);
  });
});

describe("the end of the KRS period", () => {
  const close = (user = admin) =>
    user.client.rpc("close_krs_period", { p_semester_id: id.now, p_study_program_id: id.program });
  const standing = async (student: string) =>
    must(await server.from("students").select("status").eq("id", student).single()).status;

  it("sets Non-Aktif for everyone without an approved KRS", async () => {
    expect((await close(advisor)).error?.message).toBe("not_allowed");
    expect((await close()).error?.message).toBe("krs_open");
    await run([
      () => server.from("krs").insert({ student_id: id.other, semester_id: id.now, status: "approved" }),
      () =>
        server
          .from("semesters")
          .update({ krs_closes_at: at(-1000) })
          .eq("id", id.now),
    ]);
    try {
      expect(must(await close())).toBe(1);
      expect(await standing(id.child)).toBe("inactive");
      expect(await standing(id.other)).toBe("active");
      const history = must(await child.client.rpc("status_history", { p_student_id: id.child }));
      expect(history.find((row) => row.is_active)).toMatchObject({ status: "inactive", reason: null });
      expect((await close()).data).toBe(0);
    } finally {
      await run([
        () =>
          server
            .from("semesters")
            .update({ krs_closes_at: at(HOUR) })
            .eq("id", id.now),
      ]);
    }
  });
});

describe("set_student_status", () => {
  const set = (status: "active" | "on_leave" | "inactive" | "withdrawn" | "graduated", reason = "", user = admin) =>
    user.client.rpc("set_student_status", { p_student_id: id.child, p_status: status, p_reason: reason });

  it("needs a reason, tells the student, and is logged", async () => {
    expect((await set("on_leave")).error?.message).toBe("reason_required");
    expect((await set("graduated", "Uji")).error?.message).toBe("not_allowed");
    for (const user of [child, parent, advisor]) {
      expect((await set("on_leave", "Uji", user)).error?.message).toBe("not_allowed");
    }
    expect((await set("on_leave", "Magang")).error).toBeNull();
    expect(await told(child)).toMatchObject([{ message_key: "status_changed", params: { status: "on_leave" } }]);
    for (const user of [child, parent, advisor]) {
      const rows = must(
        await user.client.from("student_semesters").select("status, reason").eq("student_id", id.child),
      );
      expect(rows).toEqual([{ status: "on_leave", reason: "Magang" }]);
    }
    expect((await set("active")).error).toBeNull();
    const log = must(
      await admin.client
        .from("audit_logs")
        .select("before, after, reason")
        .eq("entity_id", id.child)
        .order("created_at"),
    );
    expect(log[0]).toEqual({ before: { status: "active" }, after: { status: "on_leave" }, reason: "Magang" });
    expect(must(await child.client.from("student_semesters").select("id"))).toEqual([]);
  });

  it("refuses leave for someone with an approved KRS", async () => {
    await run([() => server.from("krs").insert({ student_id: id.child, semester_id: id.now, status: "approved" })]);
    expect((await set("on_leave", "Uji")).error?.message).toBe("has_krs");
  });
});

describe("the bills of an admin", () => {
  const issue = (user = admin) =>
    user.client.rpc("issue_registration_bills", { p_semester_id: id.now, p_study_program_id: id.program });
  const discount = (billId: string, amount: number, description = "Beasiswa", user = admin) =>
    user.client.rpc("set_bill_discount", { p_bill_id: billId, p_description: description, p_amount: amount });

  it("are issued once for every active student", async () => {
    expect((await issue(advisor)).error?.message).toBe("not_allowed");
    await run([() => server.from("students").update({ status: "on_leave" }).eq("id", id.other)]);
    expect(must(await issue())).toBe(1);
    expect((await issue()).data).toBe(0);
    const [mine] = must(await child.client.from("bills").select("id, kind, bill_items(amount)"));
    expect(mine).toMatchObject({ kind: "registration", bill_items: [{ amount: FEE }] });
    expect((await told(parent))[0]).toMatchObject({
      message_key: "child_bill_issued",
      href: `/parent/payments/${mine!.id}?child=${id.child}`,
    });
  });

  it("can have a discount as its own line, up to the whole fee", async () => {
    const billId = await bill();
    const old = must(await number(child, billId));
    expect((await discount(billId, 1000, "Beasiswa", child)).error?.message).toBe("not_allowed");
    expect((await discount(billId, FEE + 1)).error?.message).toBe("invalid_amount");
    expect((await discount(billId, 1000, " ")).error?.message).toBe("description_required");
    expect((await discount(billId, 400_000)).error).toBeNull();
    expect((await pay(old, child)).error?.message).toBe("number_expired");
    expect((await discount(billId, 250_000)).error).toBeNull();
    must(await pay(must(await number(child, billId)), child));
    const paid = must(await child.client.from("payments").select("amount").eq("bill_id", billId).single());
    expect(paid.amount).toBe(FEE - 250_000);
    expect((await discount(billId, 0)).error?.message).toBe("already_paid");

    const free = await bill({ kind: "sks" });
    expect((await discount(free, FEE)).error).toBeNull();
    expect(must(await server.from("bills").select("paid_at").eq("id", free).single()).paid_at).not.toBeNull();
  });

  it("bring a reminder at most once a day, and only when due soon", async () => {
    await bill({ due: 3 * DAY });
    await bill({ student: id.other, due: 20 * DAY });
    const remind = () => admin.client.rpc("remind_unpaid_bills", { p_study_program_id: id.program });
    expect(must(await remind())).toBe(1);
    expect((await remind()).data).toBe(0);
    expect((await told(child)).map((row) => row.message_key)).toEqual(["bill_due"]);
    expect((await told(parent)).map((row) => row.message_key)).toEqual(["child_bill_due"]);
    expect(await told(other)).toEqual([]);
  });
});

const split = (user: TestUser, billId: string, parts: number) =>
  user.client.rpc("split_bill", { p_bill_id: billId, p_parts: parts });
const partsOf = async (billId: string) =>
  must(
    await child.client
      .from("bill_installments")
      .select("number, amount, due_at, paid_at")
      .eq("bill_id", billId)
      .order("number"),
  );

describe("paying in parts", () => {
  it("is chosen by the family, and adds up to the bill", async () => {
    const billId = await bill();
    for (const user of [other, stranger, advisor, admin]) {
      expect((await split(user, billId, 2)).error?.message).toBe("not_allowed");
    }
    for (const parts of [0, 4]) expect((await split(child, billId, parts)).error?.message).toBe("invalid_parts");
    const old = must(await number(child, billId));
    expect((await split(parent, billId, 3)).error).toBeNull();
    const parts = await partsOf(billId);
    expect(parts.map((row) => row.amount)).toEqual([334_000, 333_000, 333_000]);
    const due = Date.parse(must(await child.client.from("bills").select("due_at").eq("id", billId).single()).due_at);
    expect(parts.map((row) => (Date.parse(row.due_at) - due) / DAY)).toEqual([0, 30, 60]);
    // The number for the whole bill stops working.
    expect((await pay(old, child)).error?.message).toBe("number_expired");
    expect((await split(child, billId, 1)).error).toBeNull();
    expect(await partsOf(billId)).toEqual([]);
  });

  it("pays each part once, and the bill with the last one", async () => {
    const billId = await bill();
    await run([() => split(child, billId, 2)]);
    const first = must(await number(child, billId));
    const again = await Promise.all([pay(first, parent), pay(first, child), pay(first, parent)]);
    expect(new Set(again.map((result) => must(result))).size).toBe(1);
    let parts = await partsOf(billId);
    expect(parts.map((row) => row.paid_at !== null)).toEqual([true, false]);
    const open = must(await child.client.from("bills").select("due_at, paid_at").eq("id", billId).single());
    expect(open).toEqual({ due_at: parts[1]!.due_at, paid_at: null });
    // Pressing the button for the old number pays nothing more.
    expect(must(await pay(first, child))).toBe(must(again[0]!));
    expect((await split(child, billId, 3)).error?.message).toBe("part_paid");
    expect(
      (await admin.client.rpc("set_bill_discount", { p_bill_id: billId, p_description: "Uji", p_amount: 1000 })).error
        ?.message,
    ).toBe("part_paid");

    const second = must(await number(parent, billId));
    expect(second).not.toBe(first);
    const twice = await Promise.all([pay(second, parent), pay(second, child)]);
    expect(new Set(twice.map((result) => must(result))).size).toBe(1);
    parts = await partsOf(billId);
    expect(parts.every((row) => row.paid_at !== null)).toBe(true);
    const payments = must(await server.from("payments").select("amount, installment_id").eq("bill_id", billId));
    expect(payments).toHaveLength(2);
    expect(payments.reduce((sum, row) => sum + row.amount, 0)).toBe(FEE);
    expect(new Set(payments.map((row) => row.installment_id)).size).toBe(2);
    expect(must(await child.client.from("bills").select("paid_at").eq("id", billId).single()).paid_at).not.toBeNull();
    expect((await number(child, billId)).error?.message).toBe("already_paid");
    // The table itself refuses a second payment for the same part too.
    const extra = await server.from("payments").insert({
      bill_id: billId,
      installment_id: payments[0]!.installment_id,
      virtual_account_id: must(
        await server
          .from("virtual_accounts")
          .insert({
            bill_id: billId,
            bank_code: "A",
            number: `0000${Date.now()}`.slice(0, 16),
            expires_at: at(DAY),
            replaced_at: at(0),
          })
          .select("id")
          .single(),
      ).id,
      amount: 1,
      paid_by: child.profileId!,
      receipt_number: `KW-${tag}`,
    });
    expect(extra.error?.code).toBe("23505");
  });

  it("is not for a late or a small bill", async () => {
    expect((await split(child, await bill({ due: -HOUR }), 2)).error?.message).toBe("bill_late");
    const small = await bill({ kind: "sks" });
    await run([() => server.from("bill_items").update({ amount: 250_000 }).eq("bill_id", small)]);
    expect((await split(child, small, 3)).error?.message).toBe("too_small");
    expect((await split(child, small, 2)).error).toBeNull();
  });

  it("opens the KRS after the first part, and a late part closes the next one", async () => {
    const krsId = must(await child.client.rpc("save_krs_draft", { p_class_ids: [id.openClass] }));
    const submit = () => child.client.rpc("submit_krs", { p_krs_id: krsId });
    const fee = await bill();
    await run([() => split(child, fee, 2)]);
    expect((await submit()).error?.message).toBe("registration_unpaid");
    must(await pay(must(await number(child, fee)), child));
    const old = await bill({ semester: id.past, kind: "sks" });
    await run([() => split(child, old, 2)]);
    must(await pay(must(await number(child, old)), child));
    await run([
      () =>
        server
          .from("bills")
          .update({ due_at: at(-HOUR) })
          .eq("id", old),
    ]);
    expect((await submit()).error?.message).toBe("bill_overdue");
    must(await pay(must(await number(child, old)), child));
    expect((await submit()).error).toBeNull();
  });
});

type ProgramInput = { quota?: number; gpa?: number; percent?: number; closes?: number };
const program = ({ quota = 5, gpa = 0, percent = 25, closes = DAY }: ProgramInput = {}, user = admin, old?: string) =>
  user.client.rpc("save_scholarship", {
    p_scholarship_id: (old ?? null) as string,
    p_title: `${TEST_CODE}Beasiswa ${tag}`,
    p_description: "",
    p_percent: percent,
    p_quota: quota,
    p_minimum_gpa: gpa,
    p_closes_at: at(closes),
  });
const apply = (user: TestUser, scholarshipId: string) =>
  user.client.rpc("apply_for_scholarship", { p_scholarship_id: scholarshipId, p_reason: SECRET });
const decide = (applicationId: string, isApproved = true, note = "", user = admin) =>
  user.client.rpc("review_scholarship", { p_application_id: applicationId, p_is_approved: isApproved, p_note: note });
const issueFees = () =>
  admin.client.rpc("issue_registration_bills", { p_semester_id: id.now, p_study_program_id: id.program });

describe("scholarships", () => {
  it("are made by admins, with sensible numbers", async () => {
    for (const user of [child, parent, advisor]) expect((await program({}, user)).error?.message).toBe("not_allowed");
    expect((await program({ percent: 101 })).error?.message).toBe("invalid_percent");
    expect((await program({ quota: 0 })).error?.message).toBe("invalid_quota");
    expect((await program({ gpa: 4.01 })).error?.message).toBe("invalid_gpa");
    expect((await program({ closes: -HOUR })).error?.message).toBe("invalid_date");
    const scholarshipId = must(await program());
    expect((await admin.client.rpc("delete_scholarship", { p_scholarship_id: scholarshipId })).error).toBeNull();
  });

  it("need the IPK, a place, and an open deadline, and are one at a time", async () => {
    const strict = must(await program({ gpa: 3.5 }));
    expect((await apply(child, strict)).error?.message).toBe("gpa_too_low");
    const publish = (moment: string | null) =>
      server.from("classes").update({ grades_published_at: moment }).eq("id", id.oldClass);
    await run([() => publish(at(-1000))]);
    try {
      must(await apply(child, strict));
    } finally {
      await run([() => publish(null)]);
    }
    const easy = must(await program());
    expect((await apply(child, easy)).error?.message).toBe("already_applied");
    expect((await apply(parent, easy)).error?.message).toBe("not_allowed");
    // Without the grade the IPK is too low again, and an approval checks it once more.
    const [mine] = must(await child.client.from("scholarship_applications").select("id"));
    expect((await decide(mine!.id)).error?.message).toBe("gpa_too_low");
    expect((await decide(mine!.id, false)).error?.message).toBe("note_required");
    expect((await decide(mine!.id, false, "Uji")).error).toBeNull();
    expect((await decide(mine!.id)).error?.message).toBe("already_decided");
    must(await apply(child, easy));
    await run([
      () =>
        server
          .from("scholarships")
          .update({ closes_at: at(-1000) })
          .eq("id", easy),
    ]);
    expect((await apply(other, easy)).error?.message).toBe("scholarship_closed");
  });

  it("give the last place to exactly one student", async () => {
    const scholarshipId = must(await program({ quota: 1 }));
    const waiting = [must(await apply(child, scholarshipId)), must(await apply(other, scholarshipId))];
    for (const user of [child, parent, advisor]) {
      expect((await decide(waiting[0]!, true, "", user)).error?.message).toBe("not_allowed");
    }
    const results = await Promise.all(waiting.map((row) => decide(row)));
    expect(results.map(({ error }) => error?.message ?? null).toSorted()).toEqual([null, "scholarship_full"]);
    const places = must(await child.client.rpc("scholarship_places"));
    expect(places.find((row) => row.scholarship_id === scholarshipId)?.taken).toBe(1);
    expect((await program({ quota: 1, percent: 30 }, admin, scholarshipId)).error?.message).toBe("percent_locked");
    // When it ends, the place is free for the other one.
    const winner = results.findIndex(({ error }) => error === null);
    const end = await admin.client.rpc("end_scholarship", { p_application_id: waiting[winner]!, p_note: "Selesai" });
    expect(end.error).toBeNull();
    expect((await decide(waiting[1 - winner]!)).error).toBeNull();
    expect((await admin.client.rpc("delete_scholarship", { p_scholarship_id: scholarshipId })).error?.message).toBe(
      "has_applications",
    );
  });

  it("lower every new bill once, and leave the old ones alone", async () => {
    const old = await bill({ semester: id.past, kind: "sks" });
    const mineId = must(await apply(child, must(await program({ percent: 25 }))));
    await run([() => decide(mineId)]);
    expect(must(await issueFees())).toBe(2);
    const items = async (billId: string) =>
      must(await child.client.from("bill_items").select("kind, amount, source").eq("bill_id", billId).order("amount"));
    const mine = must(
      await child.client.from("bills").select("id").eq("semester_id", id.now).eq("kind", "registration").single(),
    ).id;
    expect(await items(mine)).toEqual([
      { kind: "discount", amount: -FEE / 4, source: "scholarship" },
      { kind: "registration", amount: FEE, source: null },
    ]);
    expect(await items(old)).toHaveLength(1);
    // Another discount takes its place, so two are never added up.
    await run([
      () => admin.client.rpc("set_bill_discount", { p_bill_id: mine, p_description: "Uji", p_amount: 100_000 }),
    ]);
    expect(await items(mine)).toEqual([
      { kind: "discount", amount: -100_000, source: "manual" },
      { kind: "registration", amount: FEE, source: null },
    ]);
    const second = await server
      .from("bill_items")
      .insert({ bill_id: mine, kind: "discount", description: "Uji", amount: -1, source: "relief" });
    expect(second.error?.code).toBe("23505");
    // The other student has no scholarship.
    const theirs = must(await other.client.from("bills").select("bill_items(amount)"));
    expect(theirs).toEqual([{ bill_items: [{ amount: FEE }] }]);
  });

  it("stay between the student and the admins", async () => {
    must(await apply(child, must(await program())));
    expect(must(await child.client.from("scholarship_applications").select("reason"))).toEqual([{ reason: SECRET }]);
    for (const user of [other, parent, stranger, advisor]) {
      expect(must(await user.client.from("scholarship_applications").select("id"))).toEqual([]);
      expect((await user.client.rpc("scholarship_requests")).error?.message).toBe("not_allowed");
    }
    const rows = must(await admin.client.rpc("scholarship_requests"));
    expect(rows.find((row) => row.student_id === id.child)).toMatchObject({ status: "submitted", gpa: 0 });
  });
});

describe("relief", () => {
  const ask = (billId: string, user = child, reason = SECRET) =>
    user.client.rpc("request_relief", { p_bill_id: billId, p_reason: reason });
  const review = (requestId: string, amount: number, isApproved = true, note = "", user = admin) =>
    user.client.rpc("review_relief", {
      p_request_id: requestId,
      p_is_approved: isApproved,
      p_amount: amount,
      p_note: note,
    });

  it("lowers one bill, after an admin decided", async () => {
    const billId = await bill();
    for (const user of [other, parent, admin]) expect((await ask(billId, user)).error?.message).toBe("not_allowed");
    expect((await ask(billId, child, " ")).error?.message).toBe("reason_required");
    await run([() => split(child, billId, 2)]);
    const requestId = must(await ask(billId));
    expect((await ask(billId)).error?.message).toBe("already_applied");
    expect((await review(requestId, 1000, true, "", child)).error?.message).toBe("not_allowed");
    expect((await review(requestId, 0)).error?.message).toBe("invalid_amount");
    expect((await review(requestId, FEE + 1)).error?.message).toBe("invalid_amount");
    expect((await review(requestId, 400_000)).error).toBeNull();
    expect((await review(requestId, 400_000)).error?.message).toBe("already_decided");
    // Parts for the old amount are gone.
    expect(await partsOf(billId)).toEqual([]);
    must(await pay(must(await number(child, billId)), child));
    const paid = must(await child.client.from("payments").select("amount").eq("bill_id", billId).single());
    expect(paid.amount).toBe(FEE - 400_000);
    expect((await told(child)).map((row) => row.message_key)).toEqual(["relief_approved"]);
    const parentTold = await told(parent);
    expect(parentTold.map((row) => row.message_key)).toEqual(["child_relief_approved"]);
    expect(JSON.stringify(parentTold)).not.toContain(SECRET);
    expect(must(await parent.client.from("relief_requests").select("id"))).toEqual([]);
  });

  it("never comes on top of a scholarship or another discount", async () => {
    const [first, second] = [await bill(), await bill({ kind: "sks" })];
    const requestId = must(await ask(first));
    await run([
      () => admin.client.rpc("set_bill_discount", { p_bill_id: second, p_description: "Uji", p_amount: 1000 }),
    ]);
    expect((await ask(second)).error?.message).toBe("has_discount");
    // A scholarship that comes while the request waits wins.
    const applicationId = must(await apply(child, must(await program())));
    await run([() => decide(applicationId)]);
    expect((await review(requestId, 1000)).error?.message).toBe("has_scholarship");
    expect((await review(requestId, 0, false, "Sudah ada beasiswa")).error).toBeNull();
    expect((await ask(first)).error?.message).toBe("has_scholarship");
  });

  it("is over once something is paid", async () => {
    const billId = await bill();
    const requestId = must(await ask(billId));
    await run([() => split(child, billId, 2)]);
    must(await pay(must(await number(child, billId)), child));
    expect((await review(requestId, 1000)).error?.message).toBe("not_found");
    expect((await ask(billId)).error?.message).toBe("part_paid");
  });
});

describe("linking parents", () => {
  type Link = { student?: string; relationship?: string; parentId?: string; name?: string };
  const link = ({ student = id.other, relationship = "father", parentId, name }: Link, user = admin) =>
    user.client.rpc("link_parent", {
      p_student_id: student,
      p_relationship: relationship,
      ...(parentId && { p_parent_profile_id: parentId }),
      ...(name !== undefined && { p_full_name: name }),
    });

  it("is for admins, and shows the student who is linked", async () => {
    const parentId = stranger.profileId!;
    expect((await link({ parentId }, stranger)).error?.message).toBe("not_allowed");
    expect((await link({ parentId, relationship: "aunt" })).error?.message).toBe("relationship_required");
    expect((await link({ parentId: advisor.profileId! })).error?.message).toBe("parent_required");
    expect((await link({ name: " " })).error?.message).toBe("name_required");
    const linkId = must(await link({ parentId }));
    expect((await link({ parentId })).error?.message).toBe("already_linked");
    expect(must(await other.client.rpc("my_parents"))).toEqual([{ full_name: "Test parent", relationship: "father" }]);
    await bill({ student: id.other });
    expect(must(await stranger.client.from("bills").select("id"))).toHaveLength(1);

    expect((await stranger.client.rpc("unlink_parent", { p_link_id: linkId })).error?.message).toBe("not_allowed");
    expect((await admin.client.rpc("unlink_parent", { p_link_id: linkId })).error).toBeNull();
    expect(must(await stranger.client.from("bills").select("id"))).toEqual([]);
    expect((await admin.client.rpc("unlink_parent", { p_link_id: linkId })).error?.message).toBe("not_found");
  });

  it("can add a new parent, without a login", async () => {
    const linkId = must(await link({ name: "Orang Tua Uji" }));
    const row = must(
      await server
        .from("parent_links")
        .select("profiles(full_name, email, auth_user_id, role)")
        .eq("id", linkId)
        .single(),
    );
    expect(row.profiles).toMatchObject({ full_name: "Orang Tua Uji", auth_user_id: null, role: "parent" });
    expect(row.profiles?.email).toMatch(/@example\.com$/);
  });
});
