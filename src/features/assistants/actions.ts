"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { pushSoon } from "@/features/push/deliver";
import { addDays, atJakarta } from "@/lib/academic/dates";
import type { Role } from "@/lib/auth/roles";
import { getProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

import { toAssistantError, type AssistantResult } from "./errors";
import { application, classVacancy, decision, ending, hoursEntry, hoursReview, unitVacancy } from "./schemas";

type Client = Awaited<ReturnType<typeof createServerSupabase>>;
const fail = (value: unknown) => ({ ok: false as const, code: toAssistantError(value) });
const DECIDERS = ["lecturer", "admin"] as const;
const id = z.uuid({ error: "not_allowed" });
/** The generated types do not know that these arguments may be empty. */
const none = null as unknown as string;

/** Checks the role and the form, and lets the database decide the rest. */
async function run<T>(
  roles: readonly Role[],
  schema: z.ZodType<T>,
  input: unknown,
  call: (client: Client, values: T) => PromiseLike<{ error: { message: string } | null }>,
): Promise<AssistantResult> {
  const profile = await getProfile();
  if (!profile || !roles.includes(profile.role)) return fail("not_allowed");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message);
  const { error } = await call(await createServerSupabase(), parsed.data);
  if (error) return fail(error.message);
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true };
}

/** The first moment that is too late. */
const closesAt = (day: string) => atJakarta(addDays(day, 1), "00:00").toISOString();

export const saveClassVacancy = async (input: unknown): Promise<AssistantResult> =>
  run(["lecturer"], classVacancy, input, (client, values) =>
    client.rpc("save_assistant_vacancy", {
      p_vacancy_id: values.vacancyId ?? none,
      p_class_id: values.classId,
      p_unit: none,
      p_location: none,
      p_shifts: none,
      p_description: values.description,
      p_places: values.places,
      p_closes_at: closesAt(values.closesOn),
    }),
  );

export const saveUnitVacancy = async (input: unknown): Promise<AssistantResult> =>
  run(["admin"], unitVacancy, input, (client, values) =>
    client.rpc("save_assistant_vacancy", {
      p_vacancy_id: values.vacancyId ?? none,
      p_class_id: none,
      p_unit: values.unit,
      p_location: values.location,
      p_shifts: values.shifts,
      p_description: values.description,
      p_places: values.places,
      p_closes_at: closesAt(values.closesOn),
    }),
  );

export const deleteVacancy = async (vacancyId: unknown): Promise<AssistantResult> =>
  run(DECIDERS, id, vacancyId, (client, value) => client.rpc("delete_assistant_vacancy", { p_vacancy_id: value }));

export const apply = async (input: unknown): Promise<AssistantResult> =>
  run(["student"], application, input, (client, values) =>
    client.rpc("apply_as_assistant", { p_vacancy_id: values.vacancyId, p_reason: values.reason }),
  );

export const withdrawApplication = async (applicationId: unknown): Promise<AssistantResult> =>
  run(["student"], id, applicationId, (client, value) =>
    client.rpc("withdraw_assistant_application", { p_application_id: value }),
  );

export const decide = async (input: unknown): Promise<AssistantResult> =>
  run(DECIDERS, decision, input, (client, values) =>
    client.rpc("review_assistant", {
      p_application_id: values.applicationId,
      p_is_accepted: values.isAccepted,
      p_note: values.note,
    }),
  );

export const endPosition = async (input: unknown): Promise<AssistantResult> =>
  run(DECIDERS, ending, input, (client, values) =>
    client.rpc("end_assistant", { p_application_id: values.applicationId, p_note: values.note }),
  );

export const saveHours = async (input: unknown): Promise<AssistantResult> =>
  run(["student"], hoursEntry, input, (client, values) =>
    client.rpc("save_assistant_hours", {
      p_application_id: values.applicationId,
      p_entry_id: values.entryId ?? none,
      p_worked_on: values.workedOn,
      p_hours: values.hours,
      p_activity: values.activity,
    }),
  );

export const deleteHours = async (entryId: unknown): Promise<AssistantResult> =>
  run(["student"], id, entryId, (client, value) => client.rpc("delete_assistant_hours", { p_entry_id: value }));

export const reviewHours = async (input: unknown): Promise<AssistantResult> =>
  run(DECIDERS, hoursReview, input, (client, values) =>
    client.rpc("review_assistant_hours", {
      p_application_id: values.applicationId,
      p_entry_ids: values.entryIds,
      p_is_confirmed: values.isConfirmed,
      p_feedback: values.feedback,
    }),
  );
