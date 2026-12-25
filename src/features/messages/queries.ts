import "server-only";

import { z } from "zod";

import type { ChatItem } from "@/features/discussions/chat-list";
import type { Json } from "@/lib/supabase/database.types";
import { createServerSupabase } from "@/lib/supabase/server";

const failed = (error: { code: string }) => new Error(`Could not read the messages: ${error.code}`);

export type Conversation = {
  personId: string;
  name: string;
  lastBody: string;
  isLastMine: boolean;
  lastAt: string;
  unread: number;
};

export async function getConversations(): Promise<Conversation[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("my_conversations");
  if (error) throw failed(error);
  return data.map((row) => ({
    personId: row.person_id,
    name: row.full_name,
    lastBody: row.last_body,
    isLastMine: row.is_last_mine,
    lastAt: row.last_at,
    unread: row.unread,
  }));
}

export const RELATIONS = [
  "advisor",
  "supervisor",
  "supervised",
  "advisee",
  "lecturer",
  "student",
  "classmate",
] as const;
export type Contact = {
  id: string;
  name: string;
  relation: (typeof RELATIONS)[number];
  course: Json;
  section: string | null;
};

/** Everyone this person may write to. */
export async function getContacts(): Promise<Contact[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("message_contacts");
  if (error) throw failed(error);
  return data.map((row) => ({
    id: row.person_id,
    name: row.full_name,
    relation: RELATIONS.find((relation) => relation === row.relation) ?? "classmate",
    course: row.course,
    section: row.section,
  }));
}

/** Null for someone this person has no contact with. */
export async function getPerson(personId: string) {
  if (!z.uuid().safeParse(personId).success) return null;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("message_person", { p_person_id: personId });
  if (error) throw failed(error);
  const [person] = data;
  return person ? { id: personId, name: person.full_name, role: person.role, canWrite: person.can_write } : null;
}

export async function getMessages(personId: string): Promise<ChatItem[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("messages_with", { p_person_id: personId });
  if (error) throw failed(error);
  return data.map((row) => ({ id: row.message_id, body: row.body, isMine: row.is_mine, at: row.sent_at }));
}
