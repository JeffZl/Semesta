import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { TEST_CODE } from "./cleanup";
import { createTestUser, must, removeTestUsers, server, visitor, type TestUser } from "./helpers";

const DENIED = "42501";
const HOUR = 60 * 60 * 1000;
const at = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();
const tag = randomUUID().slice(0, 8);

let student: TestUser;
let other: TestUser;
let lecturer: TestUser;
let parent: TestUser;
let admin: TestUser;
let demoStudent: TestUser;

/** An event made directly, so a test can also start in the middle of one. */
async function addEvent(values: { from?: number; to?: number; closes?: number; quota?: number } = {}) {
  const { from = 24, to = from + 2, closes = Math.min(from, 12), quota = 10 } = values;
  // One clock for all three, or a millisecond in between puts the deadline after the start.
  const now = Date.now();
  const moment = (hours: number) => new Date(now + hours * HOUR).toISOString();
  const row = {
    title: `${TEST_CODE}E${tag} ${randomUUID().slice(0, 8)}`,
    description: "Test",
    kind: "seminar" as const,
    location: "Aula",
    starts_at: moment(from),
    ends_at: moment(to),
    quota,
    registration_closes_at: moment(closes),
  };
  return must(await server.from("events").insert(row).select("*").single());
}
const addRegistration = async (eventId: string, profileId: string | null) =>
  must(
    await server
      .from("event_registrations")
      .insert({ event_id: eventId, profile_id: profileId! })
      .select("id")
      .single(),
  ).id;
const register = (user: TestUser, eventId: string) => user.client.rpc("register_event", { p_event_id: eventId });
const checkIn = (user: TestUser, eventId: string) =>
  server.rpc("record_event_check_in", { p_event_id: eventId, p_profile_id: user.profileId! });
const registrationsOf = async (eventId: string) =>
  must(await server.from("event_registrations").select("*").eq("event_id", eventId));
const messagesOf = async (user: TestUser, key: string) =>
  must(await server.from("notifications").select("*").eq("profile_id", user.profileId!).eq("message_key", key));

type Event = Awaited<ReturnType<typeof addEvent>>;
const save = (user: TestUser, event: Partial<Event>, extra: { uploadId?: string; removePoster?: boolean } = {}) =>
  user.client.rpc("save_event", {
    p_event_id: (event.id ?? null) as string,
    p_title: event.title ?? `${TEST_CODE}E${tag} baru`,
    p_description: event.description ?? "Test",
    p_kind: event.kind ?? "workshop",
    p_speaker: event.speaker ?? "",
    p_location: event.location ?? "Aula",
    p_starts_at: event.starts_at ?? at(48),
    p_ends_at: event.ends_at ?? at(50),
    p_quota: event.quota ?? 5,
    p_registration_closes_at: event.registration_closes_at ?? at(24),
    p_upload_id: (extra.uploadId ?? null) as string,
    p_remove_poster: extra.removePoster ?? false,
  });

beforeAll(async () => {
  [student, other, lecturer, parent, admin, demoStudent] = await Promise.all([
    createTestUser("student"),
    createTestUser("student"),
    createTestUser("lecturer"),
    createTestUser("parent"),
    createTestUser("admin"),
    createTestUser("student", { isDemoAccount: true }),
  ]);
});

afterAll(async () => {
  const profiles = [student, other, lecturer, parent, admin, demoStudent].map(({ profileId }) => profileId!);
  await server.from("events").delete().like("title", `${TEST_CODE}E${tag}%`);
  await server.from("notifications").delete().in("profile_id", profiles);
  await server.from("audit_logs").delete().in("actor_id", profiles);
  await server.from("file_uploads").delete().in("profile_id", profiles);
  await removeTestUsers();
});

describe("registering", () => {
  it("gives the last place to only one of two people who ask together", async () => {
    for (let round = 0; round < 3; round += 1) {
      const event = await addEvent({ quota: 1 });
      const results = await Promise.all([register(student, event.id), register(other, event.id)]);
      expect(results.map(({ error }) => error?.message ?? "ok").sort()).toEqual(["event_full", "ok"]);
      expect(await registrationsOf(event.id)).toHaveLength(1);
    }
  });

  it("works once per person, for lecturers too, and a place that was given up is free again", async () => {
    const event = await addEvent({ quota: 1 });
    expect((await register(lecturer, event.id)).error).toBeNull();
    expect((await register(lecturer, event.id)).error).toBeNull();
    expect(await registrationsOf(event.id)).toHaveLength(1);
    expect((await register(student, event.id)).error?.message).toBe("event_full");
    expect((await lecturer.client.rpc("cancel_event_registration", { p_event_id: event.id })).error).toBeNull();
    expect((await register(student, event.id)).error).toBeNull();
  });

  it("stops at the deadline, also for giving up a place", async () => {
    const event = await addEvent({ closes: -1 });
    expect((await register(student, event.id)).error?.message).toBe("registration_closed");
    await addRegistration(event.id, student.profileId);
    const cancelled = await student.client.rpc("cancel_event_registration", { p_event_id: event.id });
    expect(cancelled.error?.message).toBe("registration_closed");
    expect(await registrationsOf(event.id)).toHaveLength(1);
  });

  it("is not for parents, admins, or visitors", async () => {
    const event = await addEvent();
    expect((await register(parent, event.id)).error?.message).toBe("not_allowed");
    expect((await register(admin, event.id)).error?.message).toBe("not_allowed");
    expect((await visitor().rpc("register_event", { p_event_id: event.id })).error?.code).toBe(DENIED);
  });

  it("marks what a shared demo account does, so Reset removes it", async () => {
    const event = await addEvent();
    expect((await register(demoStudent, event.id)).error).toBeNull();
    expect((await registrationsOf(event.id))[0]!.is_demo).toBe(true);
  });
});

describe("who sees what", () => {
  it("shows people only their own registration, and the number of places taken", async () => {
    const event = await addEvent();
    await Promise.all([register(student, event.id), register(other, event.id)]);
    const own = must(await student.client.from("event_registrations").select("profile_id").eq("event_id", event.id));
    expect(own).toEqual([{ profile_id: student.profileId }]);
    const seats = must(await student.client.rpc("event_seats")).find(({ event_id }) => event_id === event.id);
    expect(seats?.taken).toBe(2);
    expect(must(await admin.client.from("event_registrations").select("id").eq("event_id", event.id))).toHaveLength(2);
    expect(must(await parent.client.from("events").select("id"))).toEqual([]);
    expect(must(await parent.client.rpc("event_seats"))).toEqual([]);
  });

  it("lets nobody write the tables or call the server's functions", async () => {
    const event = await addEvent();
    const row = { event_id: event.id, profile_id: student.profileId! };
    for (const { client } of [student, admin]) {
      const results = await Promise.all([
        client.from("event_registrations").insert(row),
        client
          .from("event_registrations")
          .update({ checked_in_at: at(0) })
          .eq("event_id", event.id),
        client.from("events").update({ quota: 1 }).eq("id", event.id),
        client.from("push_subscriptions").select("id"),
        client.rpc("record_event_check_in", { p_event_id: event.id, p_profile_id: student.profileId! }),
        client.rpc("verify_certificate", { p_code: "7KQM2XWB9TRA" }),
        client.rpc("take_push_messages"),
        client.rpc("save_push_subscription", {
          p_profile_id: student.profileId!,
          p_endpoint: "https://fcm.googleapis.com/x",
          p_p256dh: "x",
          p_auth: "x",
          p_locale: "id",
        }),
      ]);
      expect(results.map(({ error }) => error?.code)).toEqual(results.map(() => DENIED));
    }
  });
});

describe("managing", () => {
  it("is only for admins", async () => {
    const event = await addEvent();
    const registration = await addRegistration(event.id, other.profileId);
    for (const user of [student, lecturer, parent]) {
      expect((await save(user, {})).error?.message).toBe("not_allowed");
      expect((await user.client.rpc("delete_event", { p_event_id: event.id })).error?.message).toBe("not_allowed");
      const marked = await user.client.rpc("set_event_presence", {
        p_registration_id: registration,
        p_is_present: true,
      });
      expect(marked.error?.message).toBe("not_allowed");
    }
  });

  it("refuses times, numbers, and texts that make no sense", async () => {
    const attempts: [Partial<Event>, string][] = [
      [{ title: " " }, "title_required"],
      [{ description: "" }, "description_required"],
      [{ location: "" }, "location_required"],
      [{ starts_at: at(50), ends_at: at(49) }, "invalid_time"],
      [{ starts_at: at(-1), ends_at: at(1), registration_closes_at: at(-1) }, "invalid_time"],
      [{ registration_closes_at: at(49) }, "invalid_deadline"],
      [{ quota: 0 }, "invalid_quota"],
      [{ id: randomUUID() }, "not_found"],
    ];
    for (const [event, code] of attempts) expect((await save(admin, event)).error?.message, code).toBe(code);

    const event = await addEvent();
    await addRegistration(event.id, student.profileId);
    await addRegistration(event.id, other.profileId);
    expect((await save(admin, { ...event, quota: 1 })).error?.message).toBe("quota_too_small");
    const over = await addEvent({ from: -5, to: -3, closes: -6 });
    expect((await save(admin, over)).error?.message).toBe("event_over");
  });

  it("tells people with a place about a new time, but not about a new text", async () => {
    const event = await addEvent();
    await addRegistration(event.id, lecturer.profileId);
    expect((await save(admin, { ...event, description: "Baru" })).error).toBeNull();
    expect(await messagesOf(lecturer, "event_changed")).toHaveLength(0);
    expect((await save(admin, { ...event, location: "Ruang lain" })).error).toBeNull();
    const [message] = await messagesOf(lecturer, "event_changed");
    expect(message).toMatchObject({ href: `/lecturer/events/${event.id}` });
    expect(message!.params).toMatchObject({ title: event.title, location: "Ruang lain" });
  });

  it("calls off an event and tells everyone, but keeps one that people came to", async () => {
    const event = await addEvent();
    await addRegistration(event.id, student.profileId);
    expect((await admin.client.rpc("delete_event", { p_event_id: event.id })).error).toBeNull();
    expect(await registrationsOf(event.id)).toHaveLength(0);
    expect((await messagesOf(student, "event_cancelled")).map(({ href }) => href)).toEqual(["/student/events"]);

    const running = await addEvent({ from: -1, to: 1 });
    await addRegistration(running.id, student.profileId);
    expect((await checkIn(student, running.id)).error).toBeNull();
    const deleted = await admin.client.rpc("delete_event", { p_event_id: running.id });
    expect(deleted.error?.message).toBe("event_has_attendees");
  });

  it("takes a poster only from an admin, and only as a picture", async () => {
    const ask = (user: TestUser, target: string | null, extension: string) =>
      user.client.rpc("start_upload", { p_bucket: "event-posters", p_target_id: target!, p_extension: extension });
    expect((await ask(student, student.profileId, "png")).error?.message).toBe("not_allowed");
    expect((await ask(admin, other.profileId, "png")).error?.message).toBe("not_allowed");
    expect((await ask(admin, admin.profileId, "pdf")).error?.message).toBe("file_type");
    const upload = must(await ask(admin, admin.profileId, "jpg"))[0]!;
    // Not before the server looked at the file.
    expect((await save(admin, {}, { uploadId: upload.upload_id })).error?.message).toBe("upload_missing");
    must(
      await server
        .from("file_uploads")
        .update({ checked_at: at(0) })
        .eq("id", upload.upload_id)
        .select("id"),
    );
    const event = await addEvent();
    expect((await save(admin, event, { uploadId: upload.upload_id })).error).toBeNull();
    const saved = must(await server.from("events").select("poster_path").eq("id", event.id).single());
    expect(saved.poster_path).toBe(upload.path);
    const removed = await save(admin, event, { removePoster: true });
    expect(removed.data).toBe(upload.path);
  });
});

describe("check-in and certificates", () => {
  it("needs a place and the right time, and counts once", async () => {
    const early = await addEvent({ from: 2, closes: 1 });
    await addRegistration(early.id, student.profileId);
    expect((await checkIn(student, early.id)).error?.message).toBe("check_in_closed");
    const over = await addEvent({ from: -3, to: -1 });
    await addRegistration(over.id, student.profileId);
    expect((await checkIn(student, over.id)).error?.message).toBe("check_in_closed");

    const event = await addEvent({ from: 0.5, closes: 0.4 });
    expect((await checkIn(student, event.id)).error?.message).toBe("not_registered");
    expect((await checkIn(student, randomUUID())).error?.message).toBe("invalid_code");
    await addRegistration(event.id, student.profileId);
    const first = must(await checkIn(student, event.id))[0]!;
    const again = must(await checkIn(student, event.id))[0]!;
    expect(first.is_new).toBe(true);
    expect(again).toEqual({ checked_in_at: first.checked_in_at, is_new: false });
  });

  it("makes a certificate that anyone can check, but only after the event", async () => {
    const event = await addEvent({ from: -1, to: 1 });
    await addRegistration(event.id, student.profileId);
    must(await checkIn(student, event.id));
    const code = (await registrationsOf(event.id))[0]!.certificate_code!;
    expect(code).toMatch(/^[2-9A-HJ-NP-Z]{12}$/);
    const verify = async (text: string) => must(await server.rpc("verify_certificate", { p_code: text }));
    expect(await verify(code)).toEqual([]);

    must(
      await server
        .from("events")
        .update({ ends_at: at(-0.1) })
        .eq("id", event.id)
        .select("id"),
    );
    const [found] = await verify(code);
    expect(Object.keys(found!).sort()).toEqual(["full_name", "kind", "location", "starts_at", "title"]);
    expect(found).toMatchObject({ full_name: "Test student", title: event.title });
    expect(await verify("222222222222")).toEqual([]);

    // Undoing the check-in makes the paper worthless.
    const registration = (await registrationsOf(event.id))[0]!.id;
    const mark = (isPresent: boolean) =>
      admin.client.rpc("set_event_presence", { p_registration_id: registration, p_is_present: isPresent });
    expect((await mark(false)).error).toBeNull();
    expect(await verify(code)).toEqual([]);
    expect((await mark(true)).error).toBeNull();
    expect((await registrationsOf(event.id))[0]!.certificate_code).not.toBe(code);
    const logs = must(await server.from("audit_logs").select("after").eq("entity_id", registration));
    expect(logs).toHaveLength(2);
  });

  it("does not let an admin mark people before check-in opens", async () => {
    const event = await addEvent();
    const registration = await addRegistration(event.id, student.profileId);
    const marked = await admin.client.rpc("set_event_presence", {
      p_registration_id: registration,
      p_is_present: true,
    });
    expect(marked.error?.message).toBe("too_early");
  });
});

describe("push messages", () => {
  const subscribe = async (user: TestUser, endpoint: string, locale = "id") =>
    must(
      await server.rpc("save_push_subscription", {
        p_profile_id: user.profileId!,
        p_endpoint: endpoint,
        p_p256dh: "key",
        p_auth: "auth",
        p_locale: locale,
      }),
    );
  const tell = async (user: TestUser, title: string) =>
    must(
      await server
        .from("notifications")
        .insert({ profile_id: user.profileId!, message_key: "announcement", params: { title } })
        .select("id")
        .single(),
    ).id;
  /** Only the messages of this test. Others may be waiting too. */
  const take = async (...ids: string[]) =>
    must(await server.rpc("take_push_messages")).filter((row) => ids.includes(row.notification_id));
  const endpoint = () => `https://fcm.googleapis.com/fcm/send/${randomUUID()}`;

  it("hands out each new message once, for every browser, in its own language", async () => {
    const before = await tell(student, "sebelum");
    const [first, second] = [endpoint(), endpoint()];
    await subscribe(student, first, "zh");
    await subscribe(student, second, "en");
    const [mine, foreign] = await Promise.all([tell(student, "satu"), tell(other, "lain")]);
    const taken = await take(before, mine, foreign);
    expect(taken.map((row) => [row.notification_id, row.endpoint, row.locale]).sort()).toEqual(
      [
        [mine, first, "zh"],
        [mine, second, "en"],
      ].sort(),
    );
    expect(await take(before, mine, foreign)).toEqual([]);
  });

  it("moves a browser to the person who signs in there next", async () => {
    const shared = endpoint();
    await subscribe(student, shared);
    await subscribe(other, shared);
    const rows = must(await server.from("push_subscriptions").select("profile_id").eq("endpoint", shared));
    expect(rows).toEqual([{ profile_id: other.profileId }]);
    const [old, current] = await Promise.all([tell(student, "a"), tell(other, "b")]);
    expect(
      (await take(old, current)).filter((row) => row.endpoint === shared).map((row) => row.notification_id),
    ).toEqual([current]);
  });

  it("stops an hour after a visitor subscribed with a demo account, and keeps only 20 browsers", async () => {
    const mine = endpoint();
    const subscription = await subscribe(demoStudent, mine);
    must(
      await server
        .from("push_subscriptions")
        .update({ created_at: at(-1.1) })
        .eq("id", subscription)
        .select("id"),
    );
    expect(await take(await tell(demoStudent, "terlambat"))).toEqual([]);
    for (let index = 0; index < 20; index += 1) await subscribe(demoStudent, endpoint());
    const rows = must(
      await server.from("push_subscriptions").select("endpoint, is_demo").eq("profile_id", demoStudent.profileId!),
    );
    expect(rows).toHaveLength(20);
    expect(rows.every(({ endpoint: address, is_demo }) => is_demo && address !== mine)).toBe(true);
  });
});
