import { randomUUID } from "node:crypto";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

import { TEST_EMAIL } from "./cleanup";
import { assertDevelopmentProject, loadEnv, requireEnv } from "../../scripts/lib/env.mjs";

type Client = SupabaseClient<Database>;
type Role = Database["public"]["Enums"]["user_role"];

loadEnv();
assertDevelopmentProject();

const url = requireEnv("NEXT_PUBLIC_SUPABASE_URL");
const options = { auth: { persistSession: false, autoRefreshToken: false } };

export const server: Client = createClient(url, requireEnv("SUPABASE_SECRET_KEY"), options);
export const visitor = (): Client => createClient(url, requireEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), options);

export type TestUser = { client: Client; authUserId: string; profileId: string | null; email: string };

const created: string[] = [];

/** A signed-in user made only for this test run. Pass null for a login without a profile. */
export async function createTestUser(role: Role | null, { isDemoAccount = false } = {}): Promise<TestUser> {
  const email = `${TEST_EMAIL}${randomUUID()}@example.com`;
  const password = randomUUID();

  const { data, error } = await server.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  created.push(data.user.id);

  let profileId: string | null = null;
  if (role) {
    const inserted = await server
      .from("profiles")
      .insert({ auth_user_id: data.user.id, email, role, full_name: `Test ${role}`, is_demo_account: isDemoAccount })
      .select("id")
      .single();
    if (inserted.error) throw inserted.error;
    profileId = inserted.data.id;
  }

  const client = visitor();
  const signedIn = await client.auth.signInWithPassword({ email, password });
  if (signedIn.error) throw signedIn.error;
  return { client, authUserId: data.user.id, profileId, email };
}

/** Removes only what createTestUser made. Runs even when a test fails. */
export async function removeTestUsers() {
  const ids = created.splice(0);
  if (ids.length === 0) return;
  const { error } = await server.from("profiles").delete().in("auth_user_id", ids);
  const results = await Promise.all(ids.map((id) => server.auth.admin.deleteUser(id)));
  const failure = error ?? results.find((result) => result.error)?.error;
  if (failure) throw failure;
}

/** Fails loudly, so a broken setup is not mistaken for a passing rule. */
export function must<T>({ data, error }: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (error) throw new Error(error.message);
  if (data === null || data === undefined) throw new Error("Expected data");
  return data;
}
