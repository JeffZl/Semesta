import "server-only";

import { randomInt } from "node:crypto";

import { DEMO_ACCOUNTS, type DemoKey } from "@/lib/demo/accounts";
import { buildDemoData } from "@/lib/demo/build";
import { isPeriod, type Period } from "@/lib/demo/periods";
import { env } from "@/lib/env";
import type { Json } from "@/lib/supabase/database.types";
import { createServiceSupabase } from "@/lib/supabase/service";

import { toDemoError, type DemoError } from "./errors";
import { ensureSeedFiles, listVisitorFiles, removeFiles } from "./files";

type Failure = { ok: false; code: DemoError };
export type LiveClass = { course: Json; section: string; room: string | null; endsAt: string };

/** These functions skip Row Level Security. Callers must check who is asking first. */

export async function replaceDemoData(period: Period, now = new Date()): Promise<{ ok: true } | Failure> {
  if (!env.isDemoMode()) return { ok: false, code: "demo_off" };
  const service = createServiceSupabase();

  const accounts = await findAccounts([
    "student",
    "freshman",
    "finalStudent",
    "graduate",
    "lecturer",
    "parent",
    "admin",
  ]);
  if (!accounts) return { ok: false, code: "accounts_missing" };

  if (!(await ensureSeedFiles())) return { ok: false, code: "unavailable" };
  const visitorFiles = await listVisitorFiles();

  const data = buildDemoData({ now, period, seed: randomInt(2 ** 31), accounts });
  const { error } = await service.rpc("replace_demo_data", { p_payload: data, p_period: period });
  if (!error) {
    // Only after the new data is in place, so a failure keeps the old data complete.
    await removeFiles(visitorFiles);
    return { ok: true };
  }

  console.error("replace_demo_data failed:", error.message, error.details);
  return { ok: false, code: toDemoError(error.message) };
}

export async function startLiveClass(): Promise<{ ok: true; live: LiveClass } | Failure> {
  if (!env.isDemoMode()) return { ok: false, code: "demo_off" };
  const service = createServiceSupabase();

  const accounts = await findAccounts(["student", "lecturer"]);
  if (!accounts) return { ok: false, code: "accounts_missing" };

  const started = await service.rpc("start_live_class", {
    p_lecturer_profile_id: accounts.lecturer,
    p_student_profile_id: accounts.student,
  });
  if (started.error) {
    console.error("start_live_class failed:", started.error.message);
    return { ok: false, code: toDemoError(started.error.message) };
  }

  const { data, error } = await service
    .from("class_sessions")
    .select("room, ends_at, classes(section, courses(name))")
    .eq("id", started.data)
    .single();
  if (error) return { ok: false, code: "unavailable" };
  const { section, courses } = data.classes;
  return { ok: true, live: { course: courses.name, section, room: data.room, endsAt: data.ends_at } };
}

export async function getDemoState(): Promise<{
  period: Period;
  generatedAt: string | null;
  isPostingStopped: boolean;
}> {
  const { data, error } = await createServiceSupabase()
    .from("demo_state")
    .select("period, generated_at, is_posting_stopped")
    .single();
  if (error) throw new Error(`Could not read the demo state: ${error.code}`);
  return {
    period: isPeriod(data.period) ? data.period : "normal",
    generatedAt: data.generated_at,
    isPostingStopped: data.is_posting_stopped,
  };
}

async function findAccounts<Key extends DemoKey>(keys: readonly Key[]): Promise<Record<Key, string> | null> {
  const { data, error } = await createServiceSupabase()
    .from("profiles")
    .select("id, email")
    .eq("is_demo_account", true);
  if (error) return null;

  const found = {} as Record<Key, string>;
  for (const key of keys) {
    const email = DEMO_ACCOUNTS.find((account) => account.key === key)?.email;
    const id = data.find((row) => row.email === email)?.id;
    if (!id) return null;
    found[key] = id;
  }
  return found;
}
