import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { TEST_CODE } from "./cleanup";
import { createTestUser, must, server, visitor, type TestUser } from "./helpers";

const DENIED = "42501";
const HOUR = 60 * 60 * 1000;
const at = (offset: number) => new Date(Date.now() + offset).toISOString();
const tag = randomUUID().slice(0, 8);
const PDF = Buffer.from("%PDF-1.4 test");

const ids = {
  faculty: randomUUID(),
  program: randomUUID(),
  otherProgram: randomUUID(),
  semester: randomUUID(),
  course: randomUUID(),
  mine: randomUUID(),
  theirs: randomUUID(),
  session: randomUUID(),
  otherSession: randomUUID(),
  teacher: randomUUID(),
  colleague: randomUUID(),
  enrolled: randomUUID(),
  classmate: randomUUID(),
  outsider: randomUUID(),
};

let enrolled: TestUser;
let classmate: TestUser;
let outsider: TestUser;
let teacher: TestUser;
let colleague: TestUser;
let parent: TestUser;
let admin: TestUser;

beforeAll(async () => {
  [enrolled, classmate, outsider, teacher, colleague, parent, admin] = (await Promise.all([
    createTestUser("student"),
    createTestUser("student"),
    createTestUser("student"),
    createTestUser("lecturer"),
    createTestUser("lecturer"),
    createTestUser("parent"),
    createTestUser("admin"),
  ])) as [TestUser, TestUser, TestUser, TestUser, TestUser, TestUser, TestUser];

  const code = `${TEST_CODE}L${tag}`;
  const year = 2100 + Math.floor(Math.random() * 7000);
  const program = { faculty_id: ids.faculty, name: { id: "Prodi" }, degree: "S1", registration_fee: 1, fee_per_sks: 1 };
  const steps = [
    () => server.from("faculties").insert({ id: ids.faculty, code, name: { id: "Fakultas" } }),
    () =>
      server.from("study_programs").insert([
        { ...program, id: ids.program, code },
        { ...program, id: ids.otherProgram, code: `${code}2` },
      ]),
    () =>
      server.from("semesters").insert({
        id: ids.semester,
        academic_year: `${year}/${year + 1}`,
        term: "ganjil",
        starts_on: "2100-01-04",
        ends_on: "2100-05-01",
        krs_opens_at: at(0),
        krs_closes_at: at(HOUR),
        is_active: false,
      }),
    () =>
      server.from("courses").insert({
        id: ids.course,
        study_program_id: ids.program,
        code,
        name: { id: "Uji" },
        sks: 3,
        recommended_semester: 1,
      }),
    () =>
      server.from("lecturers").insert([
        { id: ids.teacher, profile_id: teacher.profileId!, nidn: `L${tag}1`, faculty_id: ids.faculty },
        { id: ids.colleague, profile_id: colleague.profileId!, nidn: `L${tag}2`, faculty_id: ids.faculty },
      ]),
    () =>
      server.from("students").insert(
        [
          { id: ids.enrolled, profile_id: enrolled.profileId!, nim: `L${tag}1`, study_program_id: ids.program },
          { id: ids.classmate, profile_id: classmate.profileId!, nim: `L${tag}2`, study_program_id: ids.program },
          { id: ids.outsider, profile_id: outsider.profileId!, nim: `L${tag}3`, study_program_id: ids.otherProgram },
        ].map((row) => ({ ...row, advisor_id: ids.teacher, entry_year: 2099 })),
      ),
    () =>
      server.from("classes").insert(
        [
          { id: ids.mine, lecturer_id: ids.teacher, section: "A" },
          { id: ids.theirs, lecturer_id: ids.colleague, section: "B" },
        ].map((row) => ({ ...row, course_id: ids.course, semester_id: ids.semester, capacity: 30 })),
      ),
    () =>
      server.from("class_sessions").insert(
        [
          { id: ids.session, class_id: ids.mine, meeting_url: "https://meet.example.com/secret" },
          { id: ids.otherSession, class_id: ids.theirs, meeting_url: "https://meet.example.com/other" },
        ].map((row) => ({
          ...row,
          number: 1,
          type: "lecture" as const,
          mode: "online" as const,
          starts_at: at(HOUR),
          ends_at: at(2 * HOUR),
        })),
      ),
    () =>
      server.from("enrollments").insert([
        { student_id: ids.enrolled, class_id: ids.mine },
        { student_id: ids.classmate, class_id: ids.mine },
        { student_id: ids.outsider, class_id: ids.theirs },
      ]),
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(error.message);
  }
});

afterAll(async () => {
  await server.from("notifications").delete().in("profile_id", [enrolled.profileId!, classmate.profileId!]);
});

type Bucket = "materials" | "submissions";
const start = (user: TestUser, bucket: Bucket, target: string, extension = "pdf") =>
  user.client.rpc("start_upload", { p_bucket: bucket, p_target_id: target, p_extension: extension });
/** An upload the server has checked, without a real file. */
async function checked(user: TestUser, bucket: Bucket, target: string) {
  const { upload_id, path } = must(await start(user, bucket, target))[0]!;
  must(await server.rpc("confirm_upload", { p_upload_id: upload_id }).then(({ error }) => ({ data: true, error })));
  return { id: upload_id, path };
}

// The generated types do not know that these may be null.
const NONE = null as unknown as string;
const saveMaterial = (user: TestUser, change: Record<string, unknown> = {}) =>
  user.client.rpc("save_material", {
    p_material_id: NONE,
    p_session_id: ids.session,
    p_title: "Materi",
    p_url: "https://example.com/materi",
    p_upload_id: NONE,
    p_is_published: true,
    ...change,
  });
const saveAssignment = (user: TestUser, change: Record<string, unknown> = {}) =>
  user.client.rpc("save_assignment", {
    p_assignment_id: NONE,
    p_class_id: ids.mine,
    p_session_id: ids.session,
    p_title: "Tugas",
    p_instructions: "Kerjakan",
    p_due_at: at(HOUR),
    p_allow_late: false,
    p_upload_id: NONE,
    p_remove_attachment: false,
    ...change,
  });
const newAssignment = async (change: Record<string, unknown> = {}) =>
  must(await saveAssignment(teacher, change))[0]!.assignment_id;
const makeOverdue = (id: string) =>
  server
    .from("assignments")
    .update({ due_at: at(-HOUR) })
    .eq("id", id);
const handIn = async (user: TestUser, assignment: string) => {
  const upload = await checked(user, "submissions", assignment);
  const result = await user.client.rpc("submit_assignment", { p_assignment_id: assignment, p_upload_id: upload.id });
  return { ...result, path: upload.path };
};
const submissionOf = async (assignment: string, student: string) =>
  must(await server.from("submissions").select("*").eq("assignment_id", assignment).eq("student_id", student).single());
const review = (user: TestUser, submission: string, score: number) =>
  user.client.rpc("review_submission", { p_submission_id: submission, p_score: score, p_feedback: "Bagus" });
const countOf = async (
  user: TestUser,
  table: "materials" | "assignments" | "submissions",
  column: string,
  id: string,
) => must(await user.client.from(table).select("id").eq(column, id)).length;

describe("a student outside the class", () => {
  it("cannot read its materials, meeting link, or assignments", async () => {
    const { error } = await saveMaterial(teacher, { p_title: "Rahasia" });
    expect(error).toBeNull();
    const assignment = await newAssignment({ p_title: "Rahasia" });

    for (const user of [outsider, colleague, parent]) {
      expect(await countOf(user, "materials", "session_id", ids.session)).toBe(0);
      expect(await countOf(user, "assignments", "id", assignment)).toBe(0);
      expect(must(await user.client.from("class_sessions").select("meeting_url").eq("id", ids.session))).toEqual([]);
    }
    for (const user of [enrolled, teacher, admin]) {
      expect(await countOf(user, "materials", "session_id", ids.session)).toBeGreaterThan(0);
      expect(await countOf(user, "assignments", "id", assignment)).toBe(1);
      const sessions = must(await user.client.from("class_sessions").select("meeting_url").eq("id", ids.session));
      expect(sessions).toEqual([{ meeting_url: "https://meet.example.com/secret" }]);
    }
    for (const table of ["materials", "assignments", "submissions", "announcements"] as const) {
      expect((await visitor().from(table).select("id")).error?.code).toBe(DENIED);
    }
  });

  it("cannot hand in work or upload for that class", async () => {
    const assignment = await newAssignment();
    expect((await start(outsider, "submissions", assignment)).error?.message).toBe("not_allowed");
    expect((await start(enrolled, "materials", ids.mine)).error?.message).toBe("not_allowed");
    expect((await start(colleague, "materials", ids.mine)).error?.message).toBe("not_allowed");
  });
});

describe("private files", () => {
  it("can only be reached through the server", async () => {
    const { upload_id, path } = must(await start(teacher, "materials", ids.mine))[0]!;
    expect(path).toBe(`${ids.mine}/${teacher.profileId}/${path.split("/")[2]}`);
    const direct = await teacher.client.storage.from("materials").upload(path, PDF, { contentType: "application/pdf" });
    expect(direct.error).not.toBeNull();

    const { token } = must(await server.storage.from("materials").createSignedUploadUrl(path));
    const wrongType = await visitor()
      .storage.from("materials")
      .uploadToSignedUrl(path, token, Buffer.from("<script>"), { contentType: "text/html" });
    expect(wrongType.error).not.toBeNull();
    const sent = await visitor()
      .storage.from("materials")
      .uploadToSignedUrl(path, token, PDF, { contentType: "application/pdf" });
    expect(sent.error).toBeNull();

    for (const client of [enrolled.client, outsider.client, teacher.client, visitor()]) {
      expect((await client.storage.from("materials").download(path)).error).not.toBeNull();
      expect((await client.storage.from("materials").createSignedUrl(path, 60)).error).not.toBeNull();
      expect(must(await client.storage.from("materials").list(`${ids.mine}/${teacher.profileId}`))).toEqual([]);
    }

    // Not used before the server has checked the file, and only once after that.
    const material = { p_url: NONE, p_upload_id: upload_id };
    expect((await saveMaterial(teacher, material)).error?.message).toBe("upload_missing");
    expect((await teacher.client.rpc("confirm_upload", { p_upload_id: upload_id })).error?.code).toBe(DENIED);
    await server.rpc("confirm_upload", { p_upload_id: upload_id });
    expect((await saveMaterial(teacher, material)).error).toBeNull();
    expect((await saveMaterial(teacher, material)).error?.message).toBe("upload_missing");
  });

  it("have a type limit, and a daily limit for shared demo accounts", async () => {
    expect((await start(teacher, "materials", ids.mine, "exe")).error?.message).toBe("file_type");
    await server.from("profiles").update({ is_demo_account: true }).eq("id", teacher.profileId!);
    try {
      const old = { profile_id: teacher.profileId!, bucket: "materials", target_id: ids.mine, is_demo: true };
      const rows = Array.from({ length: 30 }, () => ({ ...old, path: randomUUID() }));
      must(await server.from("file_uploads").insert(rows).select("id"));
      expect((await start(teacher, "materials", ids.mine)).error?.message).toBe("upload_limit");
    } finally {
      await server.from("file_uploads").delete().eq("profile_id", teacher.profileId!).eq("is_demo", true);
      await server.from("profiles").update({ is_demo_account: false }).eq("id", teacher.profileId!);
    }
  });
});

describe("materials", () => {
  it("stay hidden as a draft, and tell the class when published", async () => {
    const title = `Draf ${tag}`;
    expect((await saveMaterial(teacher, { p_title: title, p_is_published: false })).error).toBeNull();
    const [draft] = must(await teacher.client.from("materials").select("id").eq("title", title));
    expect(await countOf(enrolled, "materials", "id", draft!.id)).toBe(0);
    const told = async () =>
      must(
        await enrolled.client.from("notifications").select("href, params").eq("message_key", "material_published"),
      ).filter((row) => (row.params as { title: string }).title === title);
    expect(await told()).toEqual([]);

    for (let time = 0; time < 2; time += 1) {
      const publish = { p_material_id: draft!.id, p_title: title, p_url: NONE };
      expect((await saveMaterial(teacher, publish)).error).toBeNull();
    }
    expect(await countOf(enrolled, "materials", "id", draft!.id)).toBe(1);
    expect((await told()).map((row) => row.href)).toEqual([`/student/classes/${ids.mine}?tab=materials`]);
  });

  it("belong to the lecturer of the class", async () => {
    for (const user of [enrolled, colleague, admin]) {
      expect((await saveMaterial(user)).error?.message).toBe("not_allowed");
    }
    const [any] = must(await teacher.client.from("materials").select("id").eq("session_id", ids.session).limit(1));
    const moved = await saveMaterial(colleague, { p_material_id: any!.id, p_session_id: ids.otherSession });
    expect(moved.error?.message).toBe("not_allowed");
    expect((await colleague.client.rpc("delete_material", { p_material_id: any!.id })).error?.message).toBe(
      "not_allowed",
    );
    expect((await saveMaterial(teacher, { p_url: "http://example.com" })).error).not.toBeNull();
    expect((await saveMaterial(teacher, { p_url: NONE })).error?.message).toBe("file_or_link");
  });

  it("count the first time a student opens them, and nobody can read who did", async () => {
    const title = `Dibuka ${tag}`;
    await saveMaterial(teacher, { p_title: title });
    const [material] = must(await teacher.client.from("materials").select("id").eq("title", title));
    for (const user of [enrolled, enrolled, outsider, teacher]) {
      expect((await user.client.rpc("record_material_view", { p_material_id: material!.id })).error).toBeNull();
    }
    const views = must(await server.from("material_views").select("student_id").eq("material_id", material!.id));
    expect(views).toEqual([{ student_id: ids.enrolled }]);
    for (const user of [teacher, admin]) {
      expect((await user.client.from("material_views").select("id")).error?.code).toBe(DENIED);
    }
  });
});

describe("handing in work", () => {
  it("can be replaced until the deadline, which removes a score for the old file", async () => {
    const assignment = await newAssignment();
    const first = await handIn(enrolled, assignment);
    expect(first.error).toBeNull();
    const submission = await submissionOf(assignment, ids.enrolled);
    expect((await review(teacher, submission.id, 90)).error).toBeNull();

    const second = await handIn(enrolled, assignment);
    expect(second.data).toBe(first.path);
    expect((await submissionOf(assignment, ids.enrolled)).file_path).toBe(second.path);
    expect(must(await server.from("submission_reviews").select("id").eq("submission_id", submission.id))).toEqual([]);

    const upload = await checked(enrolled, "submissions", assignment);
    await makeOverdue(assignment);
    const late = await enrolled.client.rpc("submit_assignment", {
      p_assignment_id: assignment,
      p_upload_id: upload.id,
    });
    expect(late.error?.message).toBe("deadline_passed");
    expect((await start(classmate, "submissions", assignment)).error?.message).toBe("deadline_passed");
  });

  it("is possible once after the deadline when late work is allowed", async () => {
    const assignment = await newAssignment({ p_allow_late: true });
    await makeOverdue(assignment);
    expect((await handIn(enrolled, assignment)).error).toBeNull();
    const { submitted_at } = await submissionOf(assignment, ids.enrolled);
    expect(Date.parse(submitted_at)).toBeGreaterThan(Date.now() - HOUR);
    expect((await start(enrolled, "submissions", assignment)).error?.message).toBe("already_final");
  });

  it("accepts only the student's own file", async () => {
    const assignment = await newAssignment();
    const upload = await checked(classmate, "submissions", assignment);
    const stolen = await enrolled.client.rpc("submit_assignment", {
      p_assignment_id: assignment,
      p_upload_id: upload.id,
    });
    expect(stolen.error?.message).toBe("upload_missing");
  });
});

describe("scores", () => {
  it("are visible to the student only after publishing, and never to classmates", async () => {
    const assignment = await newAssignment();
    await handIn(enrolled, assignment);
    const submission = await submissionOf(assignment, ids.enrolled);
    const publish = (user: TestUser) => user.client.rpc("publish_scores", { p_assignment_id: assignment });
    const read = async (user: TestUser) =>
      must(await user.client.from("submission_reviews").select("score").eq("submission_id", submission.id));

    for (const user of [enrolled, colleague, admin]) {
      expect((await review(user, submission.id, 100)).error?.message).toBe("not_allowed");
      expect((await publish(user)).error?.message).toBe("not_allowed");
    }
    expect((await publish(teacher)).error?.message).toBe("deadline_not_passed");
    await makeOverdue(assignment);
    expect((await publish(teacher)).error?.message).toBe("nothing_to_publish");
    expect((await review(teacher, submission.id, 101)).error?.message).toBe("invalid_score");
    expect((await review(teacher, submission.id, 87.5)).error).toBeNull();

    expect(await read(enrolled)).toEqual([]);
    expect(await read(teacher)).toEqual([{ score: 87.5 }]);
    expect((await publish(teacher)).error).toBeNull();
    expect((await publish(teacher)).error).toBeNull();
    expect(await read(enrolled)).toEqual([{ score: 87.5 }]);
    for (const user of [classmate, outsider, colleague]) {
      expect(await read(user)).toEqual([]);
      expect(await countOf(user, "submissions", "id", submission.id)).toBe(0);
    }
    const told = must(await enrolled.client.from("notifications").select("href").eq("message_key", "scores_published"));
    expect(told).toEqual([{ href: `/student/classes/${ids.mine}/assignments/${assignment}` }]);
  });
});

describe("assignments", () => {
  it("need a future deadline, and stay when work was handed in", async () => {
    expect((await saveAssignment(teacher, { p_due_at: at(-HOUR) })).error?.message).toBe("due_in_past");
    expect((await saveAssignment(colleague)).error?.message).toBe("not_allowed");
    const assignment = await newAssignment();
    await handIn(enrolled, assignment);
    const remove = (id: string) => teacher.client.rpc("delete_assignment", { p_assignment_id: id });
    expect((await remove(assignment)).error?.message).toBe("has_submissions");
    expect((await remove(await newAssignment())).error).toBeNull();
  });

  it("cannot be written directly by anyone", async () => {
    for (const user of [enrolled, teacher, admin]) {
      const attempts = await Promise.all([
        user.client.from("materials").insert({ session_id: ids.session, title: "x", url: "https://example.com" }),
        user.client
          .from("assignments")
          .update({ due_at: at(HOUR) })
          .eq("class_id", ids.mine),
        user.client.from("submissions").delete().eq("student_id", ids.enrolled),
        user.client.from("submission_reviews").update({ score: 100 }).gte("score", 0),
        user.client.from("file_uploads").select("id"),
        user.client.rpc("use_upload", { p_upload_id: randomUUID(), p_bucket: "materials", p_target_id: ids.mine }),
      ]);
      expect(attempts.map(({ error }) => error?.code)).toEqual(attempts.map(() => DENIED));
    }
  });
});

describe("announcements", () => {
  const post = (user: TestUser, scope: "class" | "program" | "all", target = NONE) =>
    user.client.rpc("post_announcement", {
      p_scope: scope,
      p_class_id: scope === "class" ? target : NONE,
      p_study_program_id: scope === "program" ? target : NONE,
      p_title: "Pengumuman",
      p_body: "Isi",
    });
  const canRead = async (user: TestUser, id: string) =>
    must(await user.client.from("announcements").select("id").eq("id", id)).length === 1;

  it("reach only the class or program they are for", async () => {
    const forClass = must(await post(teacher, "class", ids.mine));
    const forProgram = must(await post(admin, "program", ids.otherProgram));
    for (const [user, seesClass, seesProgram] of [
      [enrolled, true, false],
      [outsider, false, true],
      [teacher, true, false],
      [colleague, false, false],
      [parent, false, false],
      [admin, true, true],
    ] as const) {
      expect(await canRead(user, forClass)).toBe(seesClass);
      expect(await canRead(user, forProgram)).toBe(seesProgram);
    }
    const told = must(
      await outsider.client.from("notifications").select("message_key").eq("message_key", "announcement"),
    );
    expect(told).toHaveLength(1);
  });

  it("for everyone come from admins only, and are removed by the author or an admin", async () => {
    expect((await post(teacher, "all")).error?.message).toBe("not_allowed");
    expect((await post(teacher, "class", ids.theirs)).error?.message).toBe("not_allowed");
    expect((await post(enrolled, "class", ids.mine)).error?.message).toBe("not_allowed");
    // Inserted directly, so the test does not notify every person in the project.
    const { id } = must(
      await server
        .from("announcements")
        .insert({ author_id: admin.profileId!, scope: "all", title: "Semua", body: "Isi" })
        .select("id")
        .single(),
    );
    for (const user of [enrolled, outsider, colleague, parent]) expect(await canRead(user, id)).toBe(true);
    const remove = (user: TestUser) => user.client.rpc("delete_announcement", { p_announcement_id: id });
    expect((await remove(teacher)).error?.message).toBe("not_allowed");
    expect((await remove(admin)).error).toBeNull();
  });
});
