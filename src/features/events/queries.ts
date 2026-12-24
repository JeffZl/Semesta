import "server-only";

import { cache } from "react";
import { z } from "zod";

import type { EventKind, OwnRegistration } from "@/lib/academic/events";
import type { Role } from "@/lib/auth/roles";
import { env } from "@/lib/env";
import { createServerSupabase } from "@/lib/supabase/server";
import { createServiceSupabase } from "@/lib/supabase/service";

export type CampusEvent = {
  id: string;
  title: string;
  description: string;
  kind: EventKind;
  speaker: string | null;
  location: string;
  startsAt: string;
  endsAt: string;
  registrationClosesAt: string;
  quota: number;
  taken: number;
  posterUrl: string | null;
  /** The registration of the person who asks. */
  own: (OwnRegistration & { id: string }) | null;
};

const COLUMNS =
  "id, title, description, kind, speaker, location, starts_at, ends_at, quota, registration_closes_at, poster_path";

/** The bucket is public, so a poster has a plain address. */
const posterUrl = (path: string | null) =>
  path && `${env.supabaseUrl()}/storage/v1/object/public/event-posters/${path}`;

/** Every event, the soonest first. Row Level Security keeps other people's registrations out. */
export const getEvents = cache(async (profileId: string): Promise<CampusEvent[]> => {
  const supabase = await createServerSupabase();
  const [events, seats, own] = await Promise.all([
    supabase.from("events").select(COLUMNS).order("starts_at"),
    supabase.rpc("event_seats"),
    supabase.from("event_registrations").select("id, event_id, checked_in_at").eq("profile_id", profileId),
  ]);
  const error = events.error ?? seats.error ?? own.error;
  if (error || !events.data || !seats.data || !own.data) throw new Error(`Could not read the events: ${error?.code}`);

  const taken = new Map(seats.data.map((row) => [row.event_id, row.taken]));
  const mine = new Map(own.data.map((row) => [row.event_id, { id: row.id, checkedInAt: row.checked_in_at }]));
  return events.data.map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description,
    kind: row.kind,
    speaker: row.speaker,
    location: row.location,
    startsAt: row.starts_at,
    endsAt: row.ends_at,
    registrationClosesAt: row.registration_closes_at,
    quota: row.quota,
    taken: taken.get(row.id) ?? 0,
    posterUrl: posterUrl(row.poster_path),
    own: mine.get(row.id) ?? null,
  }));
});

/** There are only a few events, so one is read together with the others. */
export const getEvent = async (eventId: string, profileId: string): Promise<CampusEvent | null> =>
  (await getEvents(profileId)).find(({ id }) => id === eventId) ?? null;

export type Participant = { id: string; name: string; role: Role; checkedInAt: string | null };

/** For admins. Everyone else would get only their own row. */
export async function getParticipants(eventId: string): Promise<Participant[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("event_registrations")
    .select("id, checked_in_at, profiles(full_name, role)")
    .eq("event_id", eventId);
  if (error) throw new Error(`Could not read the participants: ${error.code}`);
  return data
    .map((row) => ({
      id: row.id,
      name: row.profiles.full_name,
      role: row.profiles.role,
      checkedInAt: row.checked_in_at,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export type Certificate = {
  code: string;
  name: string;
  title: string;
  kind: EventKind;
  startsAt: string;
  location: string;
};

/** The certificate of someone who came, once the event is over. For that person and admins. */
export async function getCertificate(registrationId: string, now: Date): Promise<Certificate | null> {
  if (!z.uuid().safeParse(registrationId).success) return null;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("event_registrations")
    .select("certificate_code, profiles(full_name), events(title, kind, starts_at, ends_at, location)")
    .eq("id", registrationId)
    .maybeSingle();
  if (error) throw new Error(`Could not read the certificate: ${error.code}`);
  if (!data?.certificate_code || now < new Date(data.events.ends_at)) return null;
  const { title, kind, starts_at: startsAt, location } = data.events;
  return { code: data.certificate_code, name: data.profiles.full_name, title, kind, startsAt, location };
}

/** For the public page, which has no login. The code itself is the permission. */
export async function verifyCertificate(code: string): Promise<Certificate | null> {
  const { data, error } = await createServiceSupabase().rpc("verify_certificate", { p_code: code });
  if (error) throw new Error(`Could not verify the certificate: ${error.code}`);
  const row = data[0];
  return row
    ? {
        code,
        name: row.full_name,
        title: row.title,
        kind: row.kind,
        startsAt: row.starts_at,
        location: row.location,
      }
    : null;
}
