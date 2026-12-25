import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { TEST_CODE } from "./cleanup";
import { createTestUser, must, server, visitor, type TestUser } from "./helpers";

const DENIED = "42501";
const HOUR = 60 * 60 * 1000;
const at = (offset: number) => new Date(Date.now() + offset).toISOString();
const tag = randomUUID().slice(0, 8);
const NOBODY = randomUUID();
// The generated types do not know that this may be null.
const NONE = null as unknown as string;

const id = {
  faculty: randomUUID(),
  program: randomUUID(),
  course: randomUUID(),
  mine: randomUUID(),
  theirs: randomUUID(),
  assignment: randomUUID(),
  group: randomUUID(),
  otherGroup: randomUUID(),
  teacher: randomUUID(),
  colleague: randomUUID(),
  advisor: randomUUID(),
};

/** In the class and in the group. */
let asker: TestUser;
/** In the class and in the group, on a shared demo account. */
let demo: TestUser;
/** In the class, but in another group. */
let classmate: TestUser;
/** A student of another class. */
let outsider: TestUser;
let teacher: TestUser;
/** Teaches the other class. */
let colleague: TestUser;
/** Advises the asker, and teaches neither class. */
let advisor: TestUser;
/** Of the asker. */
let parent: TestUser;
let admin: TestUser;
let owner: TestUser;

const setStopped = async (is_posting_stopped: boolean) =>
  must(await server.from("demo_state").update({ is_posting_stopped }).eq("is_only_row", true).select("id"));
/** The limit of a demo account counts everything it has posted, so a test starts from here. */
const setPosted = async (user: TestUser, ...ages: number[]) => {
  await server.from("posting_log").delete().eq("profile_id", user.profileId!);
  if (ages.length === 0) return;
  const rows = ages.map((age) => ({ profile_id: user.profileId!, created_at: at(-age) }));
  must(await server.from("posting_log").insert(rows).select("id"));
};

beforeAll(async () => {
  [asker, classmate, outsider, teacher, colleague, advisor, parent, admin, owner, demo] = (await Promise.all([
    ...(["student", "student", "student", "lecturer", "lecturer", "lecturer", "parent", "admin", "admin"] as const).map(
      (role) => createTestUser(role),
    ),
    createTestUser("student", { isDemoAccount: true }),
  ])) as [TestUser, TestUser, TestUser, TestUser, TestUser, TestUser, TestUser, TestUser, TestUser, TestUser];
  must(await server.from("profiles").update({ is_owner: true }).eq("id", owner.profileId!).select("id"));

  const code = `${TEST_CODE}D${tag}`;
  // Classmates write to each other in the active semester only. The classes are marked as demo rows, so a Reset
  // in another test file simply removes them.
  const semester = must(await server.from("semesters").select("id").eq("is_active", true).single()).id;
  const studentRows = [asker, demo, classmate, outsider].map((user, index) => ({
    id: randomUUID(),
    profile_id: user.profileId!,
    nim: `D${tag}${index}`,
    study_program_id: id.program,
    advisor_id: index === 0 ? id.advisor : id.colleague,
    entry_year: 2099,
  }));
  const [askerId, demoId, classmateId, outsiderId] = studentRows.map((row) => row.id) as [
    string,
    string,
    string,
    string,
  ];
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
          { id: id.advisor, profile_id: advisor.profileId! },
        ].map((row, index) => ({ ...row, nidn: `D${tag}${index}`, faculty_id: id.faculty })),
      ),
    () => server.from("students").insert(studentRows),
    () =>
      server
        .from("parent_links")
        .insert({ parent_profile_id: parent.profileId!, student_id: askerId, relationship: "mother" }),
    () =>
      server.from("classes").insert(
        [
          { id: id.mine, lecturer_id: id.teacher, section: "Y" },
          { id: id.theirs, lecturer_id: id.colleague, section: "Z" },
        ].map((row) => ({ ...row, course_id: id.course, semester_id: semester, capacity: 30, is_demo: true })),
      ),
    () =>
      server.from("enrollments").insert(
        [
          { student_id: askerId, class_id: id.mine },
          { student_id: demoId, class_id: id.mine },
          { student_id: classmateId, class_id: id.mine },
          { student_id: outsiderId, class_id: id.theirs },
        ].map((row) => ({ ...row, is_demo: true })),
      ),
    () =>
      server.from("assignments").insert({
        id: id.assignment,
        class_id: id.mine,
        title: "Proyek uji",
        instructions: "",
        due_at: at(HOUR),
        allow_late: false,
        group_mode: "lecturer",
        group_min: 2,
        group_max: 3,
        is_demo: true,
      }),
    () =>
      server.from("project_groups").insert(
        [
          { id: id.group, number: 1 },
          { id: id.otherGroup, number: 2 },
        ].map((row) => ({ ...row, assignment_id: id.assignment, is_demo: true })),
      ),
    () =>
      server.from("project_group_members").insert(
        [
          { group_id: id.group, student_id: askerId },
          { group_id: id.group, student_id: demoId },
          { group_id: id.otherGroup, student_id: classmateId },
        ].map((row) => ({ ...row, assignment_id: id.assignment, is_demo: true })),
      ),
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(error.message);
  }
});

afterAll(async () => {
  await setStopped(false);
});

const ask = async (user: TestUser, title = "Pertanyaan", body = "Isi pertanyaan") =>
  must(await user.client.rpc("ask_question", { p_class_id: id.mine, p_title: title, p_body: body }));
const answer = (user: TestUser, question: string, body = "Isi jawaban") =>
  user.client.rpc("answer_question", { p_question_id: question, p_body: body });
const thread = async (user: TestUser, question: string) =>
  must(await user.client.rpc("discussion_thread", { p_class_id: id.mine, p_question_id: question }));
const send = (from: TestUser, to: TestUser, body = "Isi pesan") =>
  from.client.rpc("send_message", { p_person_id: to.profileId!, p_body: body });
const messages = (user: TestUser, other: TestUser) =>
  user.client.rpc("messages_with", { p_person_id: other.profileId! });
const post = (user: TestUser, body = "Isi kiriman") =>
  user.client.rpc("post_to_group", { p_group_id: id.group, p_body: body });
const groupPosts = (user: TestUser, group = id.group) => user.client.rpc("group_posts", { p_group_id: group });
const remove = (user: TestUser, target: string) => user.client.rpc("delete_post", { p_post_id: target });
const live = (user: TestUser, kind: string, target: string) =>
  user.client.rpc("live_version", { p_kind: kind, p_id: target });
const messageOf = async (call: PromiseLike<{ error: { message: string } | null }>) =>
  (await call).error?.message ?? "ok";
const notificationsOf = async (user: TestUser, key: string, href?: string) => {
  let query = server.from("notifications").select("*").eq("profile_id", user.profileId!).eq("message_key", key);
  if (href) query = query.eq("href", href);
  return must(await query.order("created_at"));
};
const outsiders = () => ({ outsider, colleague, advisor, parent, admin, owner });

describe("the tables", () => {
  it("cannot be read or changed directly by anyone", async () => {
    const question = await ask(asker);
    expect((await send(asker, teacher)).error).toBeNull();
    const people = { asker, demo, teacher, parent, admin, owner, visitor: { client: visitor() } };
    for (const [name, { client }] of Object.entries(people)) {
      for (const table of ["discussion_posts", "conversations", "messages", "posting_log"] as const) {
        const calls = await Promise.all([
          client.from(table).select("id"),
          client.from(table).delete().neq("id", NOBODY),
          client
            .from(table)
            .update({ created_at: at(0) })
            .neq("id", NOBODY),
        ]);
        expect(
          calls.map(({ error }) => error?.code),
          `${name} ${table}`,
        ).toEqual([DENIED, DENIED, DENIED]);
      }
      const written = await Promise.all([
        client
          .from("discussion_posts")
          .insert({ class_id: id.mine, author_id: teacher.profileId!, title: "x", body: "x" }),
        client.from("messages").insert({ conversation_id: question, sender_id: teacher.profileId!, body: "x" }),
      ]);
      expect(
        written.map(({ error }) => error?.code),
        name,
      ).toEqual([DENIED, DENIED]);
    }
  });

  it("keep the helper functions for the server", async () => {
    const calls = await Promise.all([
      asker.client.rpc("claim_post", { p_body: "x" }),
      asker.client.rpc("can_discuss", { p_class_id: id.mine }),
      asker.client.rpc("may_message", { p_person_id: teacher.profileId! }),
      asker.client.rpc("message_partners", { p_profile_id: teacher.profileId! }),
      asker.client.rpc("conversation_with", { p_person_id: teacher.profileId! }),
      asker.client.rpc("notify_once", {
        p_profile_id: teacher.profileId!,
        p_is_demo: false,
        p_message_key: "x",
        p_params: {},
        p_href: "/x",
      }),
    ]);
    expect(calls.map(({ error }) => error?.code)).toEqual(calls.map(() => DENIED));
  });
});

describe("class discussion", () => {
  it("lets the class ask and answer, and tells the right person once", async () => {
    const question = await ask(asker, "Kapan kuis?", "Rahasia di isi");
    const href = `/student/classes/${id.mine}/discussion/${question}`;
    const [told] = await notificationsOf(teacher, "question_asked", href.replace("student", "lecturer"));
    expect(told!.params).toMatchObject({ title: "Kapan kuis?", section: "Y", student: "Test student" });
    expect(JSON.stringify(told)).not.toContain("Rahasia di isi");

    expect((await answer(classmate, question)).error).toBeNull();
    expect((await answer(teacher, question, "Minggu depan")).error).toBeNull();
    // Answering yourself tells nobody.
    expect((await answer(asker, question, "Terima kasih")).error).toBeNull();
    expect(await notificationsOf(asker, "question_answered", href)).toHaveLength(1);

    const posts = await thread(classmate, question);
    expect(posts.map((row) => [row.body, row.author_role, row.is_mine])).toEqual([
      ["Rahasia di isi", "student", false],
      ["Isi jawaban", "student", true],
      ["Minggu depan", "lecturer", false],
      ["Terima kasih", "student", false],
    ]);
    const list = must(await teacher.client.rpc("class_questions", { p_class_id: id.mine }));
    // The newest activity comes first.
    expect(list[0]).toMatchObject({ question_id: question, answers: 3, has_best_answer: false });
  });

  it("is closed to everyone outside the class, parents and admins included", async () => {
    const question = await ask(asker);
    expect((await answer(classmate, question)).error).toBeNull();
    const reply = (await thread(asker, question))[1]!.post_id;
    for (const [name, user] of Object.entries(outsiders())) {
      const calls = await Promise.all([
        messageOf(user.client.rpc("class_questions", { p_class_id: id.mine })),
        messageOf(user.client.rpc("discussion_thread", { p_class_id: id.mine, p_question_id: question })),
        messageOf(user.client.rpc("ask_question", { p_class_id: id.mine, p_title: "x", p_body: "x" })),
        messageOf(answer(user, question)),
        messageOf(user.client.rpc("choose_best_answer", { p_question_id: question, p_answer_id: reply })),
        messageOf(remove(user, reply)),
        messageOf(live(user, "class", id.mine)),
        messageOf(live(user, "question", question)),
      ]);
      expect(calls, name).toEqual(calls.map(() => "not_allowed"));
    }
    // Asking through the own class does not open a question of another one.
    const tricked = await outsider.client.rpc("discussion_thread", { p_class_id: id.theirs, p_question_id: question });
    expect(tricked.data).toEqual([]);
    expect((await visitor().rpc("class_questions", { p_class_id: id.mine })).error?.code).toBe(DENIED);
    expect(await thread(asker, question)).toHaveLength(2);
  });

  it("lets the person who asked, or the lecturer, mark one best answer", async () => {
    const question = await ask(asker);
    const elsewhere = await ask(asker);
    for (const user of [classmate, teacher]) expect((await answer(user, question)).error).toBeNull();
    expect((await answer(classmate, elsewhere)).error).toBeNull();
    const [, first, second] = (await thread(asker, question)).map((row) => row.post_id) as [string, string, string];
    const foreign = (await thread(asker, elsewhere))[1]!.post_id;
    const choose = (user: TestUser, chosen: string | null) =>
      messageOf(user.client.rpc("choose_best_answer", { p_question_id: question, p_answer_id: chosen ?? NONE }));
    const best = async () => (await thread(asker, question)).filter((row) => row.is_best).map((row) => row.post_id);

    expect(await choose(classmate, first)).toBe("not_allowed");
    expect(await choose(asker, foreign)).toBe("not_found");
    expect(await choose(asker, question)).toBe("not_found");
    expect(await best()).toEqual([]);
    expect(await choose(asker, first)).toBe("ok");
    expect(await best()).toEqual([first]);
    const href = `/student/classes/${id.mine}/discussion/${question}`;
    expect(await notificationsOf(classmate, "answer_chosen", href)).toHaveLength(1);
    expect(await choose(teacher, second)).toBe("ok");
    expect(await best()).toEqual([second]);
    expect(await choose(asker, null)).toBe("ok");
    expect(await best()).toEqual([]);

    // A deleted best answer leaves the question without one.
    expect(await choose(asker, first)).toBe("ok");
    expect(await messageOf(remove(classmate, first))).toBe("ok");
    expect(await best()).toEqual([]);
  });

  it("lets people delete their own posts, and the lecturer every post", async () => {
    const question = await ask(asker);
    for (const user of [classmate, teacher]) expect((await answer(user, question)).error).toBeNull();
    const [, own, lecturers] = (await thread(asker, question)).map((row) => row.post_id) as [string, string, string];
    expect(await messageOf(remove(asker, own))).toBe("not_allowed");
    expect(await messageOf(remove(classmate, question))).toBe("not_allowed");
    expect(await messageOf(remove(asker, lecturers))).toBe("not_allowed");
    expect(await messageOf(remove(classmate, own))).toBe("ok");
    expect(await thread(asker, question)).toHaveLength(2);
    // The answers go with the question.
    expect(await messageOf(remove(teacher, question))).toBe("ok");
    expect(await thread(asker, question)).toEqual([]);
    expect(must(await server.from("discussion_posts").select("id").eq("id", lecturers))).toEqual([]);
  });

  it("tells an open page when something changed", async () => {
    const question = await ask(asker);
    const versions = async () =>
      Promise.all([live(classmate, "class", id.mine), live(classmate, "question", question)]).then((all) =>
        all.map((one) => must(one)),
      );
    const before = await versions();
    expect(await versions()).toEqual(before);
    expect((await answer(teacher, question)).error).toBeNull();
    const after = await versions();
    expect(after[0]).not.toBe(before[0]);
    expect(after[1]).not.toBe(before[1]);
  });
});

describe("group discussion", () => {
  it("belongs to the group, and the lecturer only reads along", async () => {
    await setPosted(demo);
    expect((await post(asker, "Siapa mulai?")).error).toBeNull();
    expect((await post(asker, "Aku saja")).error).toBeNull();
    const seen = must(await groupPosts(demo));
    expect(seen.map((row) => [row.body, row.is_mine])).toEqual([
      ["Siapa mulai?", false],
      ["Aku saja", false],
    ]);
    const href = `/student/classes/${id.mine}/assignments/${id.assignment}/groups/${id.group}`;
    const told = await notificationsOf(demo, "group_message", href);
    expect(told).toHaveLength(1);
    expect(told[0]!.params).toEqual({ title: "Proyek uji", number: 1 });
    expect(await notificationsOf(asker, "group_message", href)).toEqual([]);

    expect(must(await groupPosts(teacher))).toHaveLength(2);
    expect(await messageOf(post(teacher))).toBe("not_allowed");
    expect(await messageOf(remove(demo, seen[0]!.post_id))).toBe("not_allowed");
    expect(await messageOf(remove(asker, seen[0]!.post_id))).toBe("ok");
    expect(await messageOf(remove(teacher, seen[1]!.post_id))).toBe("ok");
    expect(must(await groupPosts(asker))).toEqual([]);
  });

  it("is closed to other groups, other lecturers, parents, and admins", async () => {
    expect((await post(asker)).error).toBeNull();
    const [own] = must(await groupPosts(asker));
    for (const [name, user] of Object.entries({ classmate, ...outsiders() })) {
      const calls = await Promise.all([
        messageOf(groupPosts(user)),
        messageOf(post(user)),
        messageOf(remove(user, own!.post_id)),
        messageOf(live(user, "group", id.group)),
      ]);
      expect(calls, name).toEqual(calls.map(() => "not_allowed"));
    }
    expect(await messageOf(groupPosts(asker, id.otherGroup))).toBe("not_allowed");
    // A post of a group is not a question that others could answer.
    expect(await messageOf(answer(classmate, own!.post_id))).toBe("not_allowed");
  });
});

describe("personal messages", () => {
  it("reach classmates, lecturers, and the advisor, in both directions", async () => {
    const contacts = async (user: TestUser) =>
      must(await user.client.rpc("message_contacts"))
        .map((row) => [row.person_id, row.relation])
        .sort();
    const expected = (...pairs: [TestUser, string][]) => pairs.map(([user, why]) => [user.profileId!, why]).sort();
    expect(await contacts(asker)).toEqual(
      expected([demo, "classmate"], [classmate, "classmate"], [teacher, "lecturer"], [advisor, "advisor"]),
    );
    expect(await contacts(teacher)).toEqual(expected([asker, "student"], [demo, "student"], [classmate, "student"]));
    expect(await contacts(advisor)).toEqual(expected([asker, "advisee"]));
    // Being an advisee comes before being in the class.
    expect(await contacts(outsider)).toEqual(expected([colleague, "advisor"]));
    for (const user of [parent, admin, owner]) expect(await contacts(user)).toEqual([]);
  });

  it("do not reach anyone else, and never involve parents or admins", async () => {
    const pairs: [TestUser, TestUser][] = [
      [asker, outsider],
      [outsider, asker],
      [asker, colleague],
      [teacher, outsider],
      [teacher, colleague],
      [teacher, advisor],
      [asker, asker],
      ...[parent, admin, owner].flatMap((user): [TestUser, TestUser][] => [
        [user, asker],
        [asker, user],
        [user, teacher],
        [teacher, user],
      ]),
    ];
    for (const [from, to] of pairs) {
      const label = `${from.email} to ${to.email}`;
      expect(await messageOf(send(from, to)), label).toBe("not_allowed");
      expect(await messageOf(messages(from, to)), label).toBe("not_allowed");
      expect(await messageOf(live(from, "conversation", to.profileId!)), label).toBe("not_allowed");
      expect(must(await from.client.rpc("message_person", { p_person_id: to.profileId! })), label).toEqual([]);
    }
  });

  it("are read by the two people only", async () => {
    const secret = `Hanya berdua ${randomUUID()}`;
    expect((await send(asker, classmate, secret)).error).toBeNull();
    expect(must(await messages(classmate, asker)).at(-1)).toMatchObject({ body: secret, is_mine: false });
    expect(must(await messages(asker, classmate)).at(-1)).toMatchObject({ body: secret, is_mine: true });

    for (const [name, user] of Object.entries({ demo, teacher, ...outsiders() })) {
      const answers = await Promise.all([
        user.client.rpc("my_conversations"),
        messages(user, asker),
        messages(user, classmate),
        user.client.from("notifications").select("*"),
        user.client.rpc("search_app", { p_query: secret }),
        user.client.rpc("change_history", { p_kind: "grades", p_query: secret, p_page: 1 }),
      ]);
      expect(JSON.stringify(answers), name).not.toContain(secret);
    }
    expect(JSON.stringify(await notificationsOf(classmate, "message_received"))).not.toContain(secret);
  });

  it("send one notification for an unread conversation, and stay unread until they were shown", async () => {
    const href = `/student/messages/${teacher.profileId}`;
    const unread = async () => {
      const rows = must(await asker.client.rpc("my_conversations"));
      return rows.find((row) => row.person_id === teacher.profileId)?.unread;
    };
    const read = (until: string) =>
      asker.client.rpc("read_conversation", { p_person_id: teacher.profileId!, p_until: until });

    for (const body of ["Satu", "Dua", "Tiga"]) expect((await send(teacher, asker, body)).error).toBeNull();
    expect(await unread()).toBe(3);
    const told = await notificationsOf(asker, "message_received", href);
    expect(told.map((row) => row.params)).toEqual([{ name: "Test lecturer" }]);

    // The page had shown two of them when the third arrived.
    const shown = must(await messages(asker, teacher)).filter((row) => !row.is_mine);
    expect((await read(shown[1]!.sent_at)).error).toBeNull();
    expect(await unread()).toBe(1);
    expect((await notificationsOf(asker, "message_received", href))[0]!.read_at).toBeNull();
    // Reading less than before changes nothing.
    expect((await read(shown[0]!.sent_at)).error).toBeNull();
    expect(await unread()).toBe(1);

    expect((await read(shown[2]!.sent_at)).error).toBeNull();
    expect(await unread()).toBe(0);
    expect((await notificationsOf(asker, "message_received", href))[0]!.read_at).not.toBeNull();
    expect((await send(teacher, asker, "Empat")).error).toBeNull();
    expect(await notificationsOf(asker, "message_received", href)).toHaveLength(2);
    // A time in the future does not read what has not been written.
    expect((await read(at(24 * HOUR))).error).toBeNull();
    expect((await send(teacher, asker, "Lima")).error).toBeNull();
    expect(await unread()).toBe(1);
  });

  it("stay readable when two people no longer share a class, but nothing new can be sent", async () => {
    expect((await send(classmate, asker, "Sampai jumpa")).error).toBeNull();
    const own = must(await server.from("students").select("id").eq("profile_id", classmate.profileId!).single()).id;
    const left = must(await server.from("enrollments").delete().eq("student_id", own).select("*"));
    try {
      expect(must(await messages(classmate, asker)).at(-1)!.body).toBe("Sampai jumpa");
      const person = must(await classmate.client.rpc("message_person", { p_person_id: asker.profileId! }));
      expect(person).toMatchObject([{ can_write: false }]);
      expect(await messageOf(send(classmate, asker))).toBe("not_allowed");
      expect(await messageOf(send(asker, classmate))).toBe("not_allowed");
    } finally {
      must(await server.from("enrollments").insert(left).select("id"));
    }
  });
});

describe("limits", () => {
  it("refuse an empty or too long text everywhere", async () => {
    const question = await ask(asker);
    const calls = (body: string) =>
      Promise.all([
        messageOf(asker.client.rpc("ask_question", { p_class_id: id.mine, p_title: "x", p_body: body })),
        messageOf(answer(asker, question, body)),
        messageOf(post(asker, body)),
        messageOf(send(asker, teacher, body)),
      ]);
    expect(await calls(" \n ")).toEqual(Array(4).fill("body_required"));
    expect(await calls("a".repeat(2001))).toEqual(Array(4).fill("too_long"));
    expect(await calls("a".repeat(2000))).toEqual(Array(4).fill("ok"));
    for (const title of [" ", "a".repeat(201)]) {
      const call = asker.client.rpc("ask_question", { p_class_id: id.mine, p_title: title, p_body: "x" });
      expect(await messageOf(call)).toBe("title_required");
    }
  });

  it("let a demo account post 10 times per minute, in all places together", async () => {
    await setPosted(demo);
    const question = await ask(demo);
    expect((await answer(demo, question)).error).toBeNull();
    expect((await post(demo)).error).toBeNull();
    for (let count = 4; count <= 8; count += 1) expect((await send(demo, asker)).error).toBeNull();
    // Two places are left. Six requests at once do not get more than that.
    const results = await Promise.all(Array.from({ length: 6 }, () => messageOf(send(demo, asker))));
    expect(results.sort()).toEqual(["ok", "ok", ...Array(4).fill("posting_too_fast")]);
    // Deleting does not give a place back.
    expect(await messageOf(remove(demo, question))).toBe("ok");
    expect(await messageOf(post(demo))).toBe("posting_too_fast");
    // What was refused is not saved, and someone without a demo account goes on.
    expect(must(await messages(asker, demo)).filter((row) => !row.is_mine)).toHaveLength(7);
    for (let count = 1; count <= 11; count += 1) expect((await send(asker, demo)).error).toBeNull();
  });

  it("let a demo account post 100 times per day", async () => {
    await setPosted(demo, ...Array<number>(99).fill(2 * HOUR), 25 * HOUR);
    expect((await send(demo, asker)).error).toBeNull();
    const question = await ask(asker);
    expect(await messageOf(send(demo, asker))).toBe("posting_limit");
    expect(await messageOf(answer(demo, question))).toBe("posting_limit");
    expect(await messageOf(post(demo))).toBe("posting_limit");
    // Reading goes on.
    expect((await messages(demo, asker)).error).toBeNull();
    await setPosted(demo);
    expect((await answer(demo, question)).error).toBeNull();
  });

  it("mark everything around a demo account as demo data, so Reset removes it", async () => {
    await setPosted(demo);
    expect((await send(advisor, asker)).error).toBeNull();
    expect((await send(asker, demo)).error).toBeNull();
    const rows = must(await server.from("conversations").select("is_demo, first_id, second_id, messages(is_demo)"));
    const between = (one: TestUser, other: TestUser) =>
      rows.find((row) => [one, other].every((user) => [row.first_id, row.second_id].includes(user.profileId!)))!;
    expect(between(asker, demo).is_demo).toBe(true);
    expect(between(asker, demo).messages.every((row) => row.is_demo)).toBe(true);
    expect(between(advisor, asker).is_demo).toBe(false);
    const told = await notificationsOf(demo, "message_received");
    expect(told.length > 0 && told.every((row) => row.is_demo)).toBe(true);
  });
});

describe("the owner's switch", () => {
  const change = (user: TestUser, stopped: boolean) =>
    messageOf(user.client.rpc("set_posting_stopped", { p_is_stopped: stopped }));

  it("belongs to the owner only", async () => {
    for (const user of [asker, demo, teacher, parent, admin]) {
      expect(await change(user, true)).toBe("not_allowed");
    }
    expect((await visitor().rpc("set_posting_stopped", { p_is_stopped: true })).error?.code).toBe(DENIED);
    await admin.client.from("demo_state").update({ is_posting_stopped: true }).eq("is_only_row", true);
    expect(must(await server.from("demo_state").select("is_posting_stopped").single()).is_posting_stopped).toBe(false);
  });

  it("stops every new post for everyone, while reading and deleting go on", async () => {
    await setPosted(demo);
    const question = await ask(asker);
    expect((await answer(demo, question)).error).toBeNull();
    const reply = (await thread(asker, question))[1]!.post_id;
    const everything = (user: TestUser, other: TestUser) =>
      Promise.all([
        messageOf(user.client.rpc("ask_question", { p_class_id: id.mine, p_title: "x", p_body: "x" })),
        messageOf(answer(user, question)),
        messageOf(send(user, other)),
      ]);
    try {
      expect(await change(owner, true)).toBe("ok");
      expect(must(await asker.client.rpc("posting_is_stopped"))).toBe(true);
      for (const [user, other] of [
        [asker, teacher],
        [demo, teacher],
        [teacher, asker],
      ] as const) {
        expect(await everything(user, other), user.email).toEqual(Array(3).fill("posting_stopped"));
      }
      expect(await messageOf(post(asker))).toBe("posting_stopped");
      // An outsider still learns nothing about the switch or the class.
      expect(await messageOf(answer(outsider, question))).toBe("not_allowed");
      expect(await thread(teacher, question)).toHaveLength(2);
      expect((await messages(asker, teacher)).error).toBeNull();
      expect(await messageOf(remove(demo, reply))).toBe("ok");
    } finally {
      expect(await change(owner, false)).toBe("ok");
    }
    expect(await everything(asker, teacher)).toEqual(["ok", "ok", "ok"]);
  });
});
