"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { pushSoon } from "@/features/push/deliver";
import { atJakarta } from "@/lib/academic/dates";
import { getProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

import { toFirstYearError, type FirstYearError, type FirstYearResult } from "./errors";
import { campusNote, orientationDay, orientationGroup, placement, presence } from "./schemas";

type Client = Awaited<ReturnType<typeof createServerSupabase>>;
type Answer<Data> = { data: Data; error: { message: string } | null };
const fail = (value: unknown) => ({ ok: false as const, code: toFirstYearError(value) });

/** Everything here is for admins. The database checks the role again, and all the rules. */
async function run<T, Data>(
  schema: z.ZodType<T>,
  input: unknown,
  call: (client: Client, values: T) => PromiseLike<Answer<Data>>,
): Promise<{ ok: true; data: Data } | { ok: false; code: FirstYearError }> {
  if ((await getProfile())?.role !== "admin") return fail("not_allowed");
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message);
  const { data, error } = await call(await createServerSupabase(), parsed.data);
  if (error) return fail(error.message);
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true, data };
}
const plain = (result: { ok: true } | { ok: false; code: FirstYearError }): FirstYearResult =>
  result.ok ? { ok: true } : result;

const id = z.uuid({ error: "not_found" });

export const saveDay = async (input: unknown): Promise<FirstYearResult> =>
  plain(
    await run(orientationDay, input, (client, values) =>
      client.rpc("save_orientation_day", {
        // The generated types do not know that this may be empty.
        p_day_id: values.dayId as string,
        p_title: values.title,
        p_starts_at: atJakarta(values.date, values.startTime).toISOString(),
        p_ends_at: atJakarta(values.date, values.endTime).toISOString(),
        p_location: values.location,
        p_bring: values.bring,
        p_wear: values.wear,
      }),
    ),
  );

/** Its page is gone afterwards, so this goes back to the list. */
export async function deleteDay(dayId: unknown): Promise<FirstYearResult> {
  const result = await run(id, dayId, (client, value) => client.rpc("delete_orientation_day", { p_day_id: value }));
  if (!result.ok) return result;
  redirect("/admin/first-year?view=orientation");
}

/** For someone whose phone does not work, or to undo a mistake. Logged by the database. */
export const setDayPresence = async (input: unknown): Promise<FirstYearResult> =>
  plain(
    await run(presence, input, (client, values) =>
      client.rpc("set_orientation_presence", {
        p_day_id: values.dayId,
        p_student_id: values.studentId,
        p_is_present: values.isPresent,
      }),
    ),
  );

export const saveGroup = async (input: unknown): Promise<FirstYearResult> =>
  plain(
    await run(orientationGroup, input, (client, values) =>
      client.rpc("save_orientation_group", { p_group_id: values.groupId as string, p_mentor_id: values.mentorId }),
    ),
  );

export const deleteGroup = async (groupId: unknown): Promise<FirstYearResult> =>
  plain(await run(id, groupId, (client, value) => client.rpc("delete_orientation_group", { p_group_id: value })));

export const placeStudent = async (input: unknown): Promise<FirstYearResult> =>
  plain(
    await run(placement, input, (client, values) =>
      client.rpc("place_first_year", { p_student_id: values.studentId, p_group_id: values.groupId }),
    ),
  );

export async function fillGroups(): Promise<{ ok: true; count: number } | { ok: false; code: FirstYearError }> {
  const result = await run(z.undefined(), undefined, (client) => client.rpc("fill_orientation_groups"));
  return result.ok ? { ok: true, count: result.data ?? 0 } : result;
}

export const saveNote = async (input: unknown): Promise<FirstYearResult> =>
  plain(
    await run(campusNote, input, (client, values) =>
      client.rpc("save_campus_note", {
        p_note_id: values.noteId as string,
        p_kind: values.kind,
        p_title: values.title,
        p_body: values.body,
      }),
    ),
  );

export const deleteNote = async (noteId: unknown): Promise<FirstYearResult> =>
  plain(await run(id, noteId, (client, value) => client.rpc("delete_campus_note", { p_note_id: value })));
