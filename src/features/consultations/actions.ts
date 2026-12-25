"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";

import { pushSoon } from "@/features/push/deliver";
import { slotTimes } from "@/lib/academic/consultations";
import { getProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

import { toConsultationError, type ConsultationResult } from "./errors";
import { bookSchema, cancelSlotSchema, noteSchema, openSlotsSchema, slotIdSchema } from "./schemas";

const fail = (value: unknown): ConsultationResult => ({ ok: false, code: toConsultationError(value) });

/** Checks the role and the form, and lets the database decide the rest. */
async function run<T>(
  role: "student" | "lecturer",
  schema: z.ZodType<T>,
  input: unknown,
  call: (
    supabase: Awaited<ReturnType<typeof createServerSupabase>>,
    values: T,
  ) => PromiseLike<{ error: { message: string } | null }>,
): Promise<ConsultationResult> {
  if ((await getProfile())?.role !== role) return fail("not_allowed");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message);
  const { error } = await call(await createServerSupabase(), parsed.data);
  if (error) return fail(error.message);
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true };
}

export const openSlots = async (input: unknown) =>
  run("lecturer", openSlotsSchema, input, (supabase, values) =>
    supabase.rpc("open_consultation_slots", {
      p_starts_at: slotTimes(values.date, values.startTime, values.minutes, values.count)![0]!.startsAt.toISOString(),
      p_minutes: values.minutes,
      p_count: values.count,
      p_mode: values.mode,
      p_room: values.mode === "onsite" ? values.room : "",
      p_meeting_url: values.mode === "online" ? values.meetingUrl : "",
    }),
  );

export const bookSlot = async (input: unknown) =>
  run("student", bookSchema, input, (supabase, { slotId, topic }) =>
    supabase.rpc("book_consultation", { p_slot_id: slotId, p_topic: topic }),
  );

export const giveBackSlot = async (slotId: unknown) =>
  run("student", slotIdSchema, slotId, (supabase, id) => supabase.rpc("give_back_consultation", { p_slot_id: id }));

export const cancelSlot = async (input: unknown) =>
  run("lecturer", cancelSlotSchema, input, (supabase, { slotId, reason }) =>
    supabase.rpc("cancel_consultation", { p_slot_id: slotId, p_reason: reason }),
  );

export const saveNote = async (input: unknown) =>
  run("lecturer", noteSchema, input, (supabase, { slotId, note }) =>
    supabase.rpc("save_consultation_note", { p_slot_id: slotId, p_note: note }),
  );
