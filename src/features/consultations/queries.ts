import "server-only";

import { cache } from "react";

import { rows } from "@/features/admin/queries";
import type { Appointment } from "@/features/schedule/types";
import { createServerSupabase } from "@/lib/supabase/server";

/** The bookings of a student, or every slot of a lecturer. */
export const getConsultations = cache(async () => {
  const supabase = await createServerSupabase();
  return rows(await supabase.rpc("my_consultations")).map((row) => ({
    id: row.slot_id,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    mode: row.mode,
    // The generated types do not know that these can be empty.
    room: row.room as string | null,
    meetingUrl: row.meeting_url as string | null,
    /** The lecturer for a student, and the student for a lecturer. Null for a free slot. */
    person: row.person_name as string | null,
    isBooked: row.is_booked,
    topic: row.topic as string | null,
    cancelledAt: row.cancelled_at as string | null,
    cancelReason: row.cancel_reason as string | null,
    note: row.note as string | null,
  }));
});
export type Consultation = Awaited<ReturnType<typeof getConsultations>>[number];

/** What an advisee can choose from. The meeting link is not part of it. */
export async function getFreeSlots() {
  const supabase = await createServerSupabase();
  return rows(await supabase.rpc("free_consultation_slots")).map((row) => ({
    id: row.slot_id,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    mode: row.mode,
    room: row.room as string | null,
    /** At the same time as a class or sidang of the student. */
    isClash: row.is_clash,
  }));
}
export type FreeSlot = Awaited<ReturnType<typeof getFreeSlots>>[number];

/** Booked consultations in this time, for Jadwal and Hari Ini. */
export async function getAppointments(from: Date, to: Date): Promise<Appointment[]> {
  return (await getConsultations()).flatMap((slot) => {
    const start = Date.parse(slot.startsAt);
    if (!slot.isBooked || slot.cancelledAt || start < from.getTime() || start >= to.getTime()) return [];
    const { id, startsAt, endsAt, mode, room, meetingUrl, person, topic } = slot;
    return [{ id, startsAt, endsAt, mode, room, meetingUrl, person: person ?? "", topic: topic ?? "" }];
  });
}
