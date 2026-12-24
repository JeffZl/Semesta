"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { checkUpload, discardFile } from "@/features/files/storage";
import { pushSoon } from "@/features/push/deliver";
import { atJakarta, isIsoDate } from "@/lib/academic/dates";
import { EVENT_KINDS } from "@/lib/academic/events";
import type { Role } from "@/lib/auth/roles";
import { getProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

import { toEventError, type EventResult } from "./errors";

const fail = (value: unknown): { ok: false; code: ReturnType<typeof toEventError> } => ({
  ok: false,
  code: toEventError(value),
});
const signedInAs = async (...roles: Role[]) => {
  const profile = await getProfile();
  return profile && roles.includes(profile.role) ? profile : null;
};
const isId = (value: unknown): value is string => z.uuid().safeParse(value).success;
const done = (): EventResult => {
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true };
};

const text = (required: string, longest: number) =>
  z.string().trim().min(1, { error: required }).max(longest, { error: "too_long" });
const day = (code: string) => z.string().refine(isIsoDate, { error: code });
const clock = (code: string) => z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: code });

const eventSchema = z.object({
  eventId: z.uuid({ error: "not_found" }).nullable(),
  title: text("title_required", 150),
  kind: z.enum(EVENT_KINDS, { error: "unavailable" }),
  speaker: z.string().trim().max(200, { error: "too_long" }),
  location: text("location_required", 200),
  date: day("date_required"),
  startTime: clock("date_required"),
  endTime: clock("date_required"),
  deadlineDate: day("deadline_required"),
  deadlineTime: clock("deadline_required"),
  quota: z.coerce
    .number({ error: "invalid_quota" })
    .int({ error: "invalid_quota" })
    .min(1, { error: "invalid_quota" })
    .max(5000, { error: "invalid_quota" }),
  description: text("description_required", 3000),
  uploadId: z.uuid({ error: "upload_missing" }).nullable(),
  removePoster: z.boolean(),
});

/** Adds or changes an event. The database checks the times and the quota, and tells people about a new time. */
export async function saveEvent(input: unknown): Promise<EventResult> {
  const profile = await signedInAs("admin");
  if (!profile) return fail("not_allowed");
  const parsed = eventSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message);
  const values = parsed.data;
  if (values.uploadId) {
    const checked = await checkUpload(values.uploadId, profile.id);
    if (checked !== "ok") return fail(checked);
  }
  const moment = (date: string, time: string) => atJakarta(date, time).toISOString();
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("save_event", {
    // The generated types do not know that these two may be empty.
    p_event_id: values.eventId as string,
    p_upload_id: values.uploadId as string,
    p_title: values.title,
    p_description: values.description,
    p_kind: values.kind,
    p_speaker: values.speaker,
    p_location: values.location,
    p_starts_at: moment(values.date, values.startTime),
    p_ends_at: moment(values.date, values.endTime),
    p_quota: values.quota,
    p_registration_closes_at: moment(values.deadlineDate, values.deadlineTime),
    p_remove_poster: values.removePoster,
  });
  if (error) return fail(error.message);
  await discardFile("event-posters", data);
  return done();
}

/** Also calls an event off. Its page is gone afterwards, so this goes back to the list. */
export async function deleteEvent(eventId: unknown): Promise<EventResult> {
  if (!(await signedInAs("admin"))) return fail("not_allowed");
  if (!isId(eventId)) return fail("not_found");
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("delete_event", { p_event_id: eventId });
  if (error) return fail(error.message);
  await discardFile("event-posters", data);
  pushSoon();
  revalidatePath("/", "layout");
  redirect("/admin/events");
}

export async function registerForEvent(eventId: unknown): Promise<EventResult> {
  if (!(await signedInAs("student", "lecturer"))) return fail("not_allowed");
  if (!isId(eventId)) return fail("not_found");
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("register_event", { p_event_id: eventId });
  return error ? fail(error.message) : done();
}

export async function cancelRegistration(eventId: unknown): Promise<EventResult> {
  if (!(await signedInAs("student", "lecturer"))) return fail("not_allowed");
  if (!isId(eventId)) return fail("not_found");
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("cancel_event_registration", { p_event_id: eventId });
  return error ? fail(error.message) : done();
}

/** For someone whose phone does not work, or to undo a mistake. Logged by the database. */
export async function setPresence(registrationId: unknown, isPresent: unknown): Promise<EventResult> {
  if (!(await signedInAs("admin"))) return fail("not_allowed");
  if (!isId(registrationId) || typeof isPresent !== "boolean") return fail("not_found");
  const supabase = await createServerSupabase();
  const { error } = await supabase.rpc("set_event_presence", {
    p_registration_id: registrationId,
    p_is_present: isPresent,
  });
  return error ? fail(error.message) : done();
}
