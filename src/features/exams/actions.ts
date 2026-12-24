"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { pushSoon } from "@/features/push/deliver";
import { getProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

const schema = z.object({ semesterId: z.uuid(), type: z.enum(["uts", "uas"]) });

/** Gives a seat to every student who does not have one yet. Returns how many seats, or null when it failed. */
export async function assignSeats(input: unknown): Promise<number | null> {
  const parsed = schema.safeParse(input);
  if (!parsed.success || (await getProfile())?.role !== "admin") return null;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("assign_exam_seats", {
    p_semester_id: parsed.data.semesterId,
    p_type: parsed.data.type,
  });
  if (error) return null;
  pushSoon();
  revalidatePath("/", "layout");
  return data;
}
