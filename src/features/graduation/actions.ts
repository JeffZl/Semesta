"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { checkUpload, discardFile } from "@/features/files/storage";
import { pushSoon } from "@/features/push/deliver";
import { addDays, atJakarta, isIsoDate } from "@/lib/academic/dates";
import { ACTIVITY_KINDS, hasWork, MAX_GUESTS, OCCUPATIONS, TOGA_SIZES, WAITING_TIMES } from "@/lib/academic/graduation";
import type { Role } from "@/lib/auth/roles";
import { getProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

import { toGraduationError, type GraduationError, type GraduationResult } from "./errors";

type Client = Awaited<ReturnType<typeof createServerSupabase>>;
type Answer<Data> = { data: Data; error: { message: string } | null };
const fail = (value: unknown) => ({ ok: false as const, code: toGraduationError(value) });

/** Checks the role and the form, and lets the database decide the rest. */
async function run<T, Data>(
  role: Role,
  schema: z.ZodType<T>,
  input: unknown,
  call: (client: Client, values: T) => PromiseLike<Answer<Data>>,
): Promise<{ ok: true; data: Data } | { ok: false; code: GraduationError }> {
  if ((await getProfile())?.role !== role) return fail("not_allowed");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message);
  const { data, error } = await call(await createServerSupabase(), parsed.data);
  if (error) return fail(error.message);
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true, data };
}
const plain = (result: { ok: true } | { ok: false; code: GraduationError }): GraduationResult =>
  result.ok ? { ok: true } : result;

const id = z.uuid({ error: "not_allowed" });
const nothing = z.undefined({ error: "not_allowed" });
const note = z.string({ error: "note_required" }).trim().max(1000, { error: "note_required" });
/** A yes may come without a note. A no always says why. */
const decision = z
  .object({ id, isYes: z.boolean({ error: "not_allowed" }), note })
  .refine(({ isYes, note: text }) => isYes || text !== "", { error: "note_required" });

// Activity points ------------------------------------------------------------------------------------

const activity = z.object({
  kind: z.enum(ACTIVITY_KINDS, { error: "not_allowed" }),
  title: z.string().trim().min(1, { error: "title_required" }).max(200, { error: "title_required" }),
  heldOn: z.string().refine(isIsoDate, { error: "invalid_date" }),
  uploadId: z.uuid({ error: "file_required" }),
});

export async function submitActivity(input: unknown): Promise<GraduationResult> {
  const profile = await getProfile();
  const parsed = activity.safeParse(input);
  if (profile?.role === "student" && parsed.success) {
    const checked = await checkUpload(parsed.data.uploadId, profile.id);
    if (checked !== "ok") return fail(checked);
  }
  return plain(
    await run("student", activity, input, (client, values) =>
      client.rpc("submit_activity", {
        p_kind: values.kind,
        p_title: values.title,
        p_held_on: values.heldOn,
        p_upload_id: values.uploadId,
      }),
    ),
  );
}

export async function withdrawActivity(claimId: unknown): Promise<GraduationResult> {
  const result = await run("student", id, claimId, (client, value) =>
    client.rpc("withdraw_activity", { p_claim_id: value }),
  );
  if (result.ok) await discardFile("activity-proofs", result.data);
  return plain(result);
}

export const reviewActivity = async (input: unknown) =>
  plain(
    await run("lecturer", decision, input, (client, values) =>
      client.rpc("review_activity", { p_claim_id: values.id, p_is_approved: values.isYes, p_note: values.note }),
    ),
  );

// Yudisium -------------------------------------------------------------------------------------------

const clearance = decision.and(z.object({ kind: z.enum(["library", "lab"], { error: "not_allowed" }) }));
export const setClearance = async (input: unknown) =>
  plain(
    await run("admin", clearance, input, (client, values) =>
      client.rpc("set_clearance", {
        p_student_id: values.id,
        p_kind: values.kind,
        p_is_cleared: values.isYes,
        p_note: values.note,
      }),
    ),
  );

const day = z.string({ error: "invalid_dates" }).refine(isIsoDate, { error: "invalid_dates" });
const period = z
  .object({ opensOn: day, closesOn: day })
  .refine(({ opensOn, closesOn }) => opensOn <= closesOn, { error: "invalid_dates" });
/** The last day counts, so the period closes at the midnight after it. */
export const savePeriod = async (input: unknown) =>
  plain(
    await run("admin", period, input, (client, { opensOn, closesOn }) =>
      client.rpc("save_graduation_period", {
        p_opens_at: atJakarta(opensOn, "00:00").toISOString(),
        p_closes_at: atJakarta(addDays(closesOn, 1), "00:00").toISOString(),
      }),
    ),
  );

export const registerGraduation = async () =>
  plain(await run("student", nothing, undefined, (client) => client.rpc("register_graduation")));
export const withdrawGraduation = async () =>
  plain(await run("student", nothing, undefined, (client) => client.rpc("withdraw_graduation")));
export const decideGraduation = async (input: unknown) =>
  plain(
    await run("admin", decision, input, (client, values) =>
      client.rpc("decide_graduation", {
        p_registration_id: values.id,
        p_is_approved: values.isYes,
        p_note: values.note,
      }),
    ),
  );

// Wisuda ---------------------------------------------------------------------------------------------

const clock = z.string({ error: "invalid_dates" }).regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: "invalid_dates" });
const ceremony = z.object({
  ceremonyId: z.uuid({ error: "not_found" }).nullable(),
  location: z.string().trim().min(1, { error: "location_required" }).max(200, { error: "location_required" }),
  date: day,
  startTime: clock,
  endTime: clock,
  closesOn: day,
  quota: z.coerce
    .number({ error: "invalid_quota" })
    .int({ error: "invalid_quota" })
    .min(1, { error: "invalid_quota" })
    .max(5000, { error: "invalid_quota" }),
});
export async function saveCeremony(input: unknown): Promise<GraduationResult> {
  return plain(
    await run("admin", ceremony, input, (client, values) => {
      const startsAt = atJakarta(values.date, values.startTime);
      const lastMoment = atJakarta(addDays(values.closesOn, 1), "00:00");
      return client.rpc("save_ceremony", {
        // The generated types do not know that this may be empty.
        p_ceremony_id: values.ceremonyId as string,
        p_starts_at: startsAt.toISOString(),
        p_ends_at: atJakarta(values.date, values.endTime).toISOString(),
        p_location: values.location,
        p_quota: values.quota,
        // On the day itself people can register until it starts.
        p_registration_closes_at: (values.closesOn === values.date ? startsAt : lastMoment).toISOString(),
      });
    }),
  );
}

/** Also calls a wisuda off. Its page is gone afterwards, so this goes back to the list. */
export async function deleteCeremony(ceremonyId: unknown): Promise<GraduationResult> {
  const result = await run("admin", id, ceremonyId, (client, value) =>
    client.rpc("delete_ceremony", { p_ceremony_id: value }),
  );
  if (!result.ok) return result;
  redirect("/admin/graduation?view=ceremony");
}

const seat = z.object({
  ceremonyId: z.uuid({ error: "not_found" }),
  toga: z.enum(TOGA_SIZES, { error: "toga_required" }),
  guests: z.coerce
    .number({ error: "invalid_guests" })
    .int({ error: "invalid_guests" })
    .min(0, { error: "invalid_guests" })
    .max(MAX_GUESTS, { error: "invalid_guests" }),
});
/** Takes a seat, or changes the toga and the guests of the seat that is already taken. */
export const registerCeremony = async (input: unknown) =>
  plain(
    await run("student", seat, input, (client, values) =>
      client.rpc("register_ceremony", {
        p_ceremony_id: values.ceremonyId,
        p_toga_size: values.toga,
        p_guests: values.guests,
      }),
    ),
  );
export const cancelSeat = async (ceremonyId: unknown) =>
  plain(
    await run("student", id, ceremonyId, (client, value) =>
      client.rpc("cancel_ceremony_registration", { p_ceremony_id: value }),
    ),
  );

const presence = z.object({ registrationId: id, isPresent: z.boolean({ error: "not_allowed" }) });
/** For someone whose phone does not work, or to undo a mistake. Logged by the database. */
export const setCeremonyPresence = async (registrationId: unknown, isPresent: unknown) =>
  plain(
    await run("admin", presence, { registrationId, isPresent }, (client, values) =>
      client.rpc("set_ceremony_presence", {
        p_registration_id: values.registrationId,
        p_is_present: values.isPresent,
      }),
    ),
  );

// Tracer study ---------------------------------------------------------------------------------------

const scale = z.coerce.number().int().min(1).max(5);
const tracer = z
  .object({
    occupation: z.enum(OCCUPATIONS),
    waiting: z.enum(WAITING_TIMES).optional(),
    relevance: scale.optional(),
    preparation: scale,
  })
  .refine(({ occupation, waiting, relevance }) => !hasWork(occupation) || (waiting && relevance));
export async function submitTracer(input: unknown): Promise<GraduationResult> {
  if (!tracer.safeParse(input).success) return fail("tracer_incomplete");
  return plain(
    await run("student", tracer, input, (client, { occupation, waiting, relevance, preparation }) =>
      client.rpc("submit_tracer", {
        p_occupation: occupation,
        // The generated types do not know that these two may be empty.
        p_waiting: (waiting ?? null) as string,
        p_relevance: (relevance ?? null) as number,
        p_preparation: preparation,
      }),
    ),
  );
}
