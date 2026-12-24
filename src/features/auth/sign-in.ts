import "server-only";

import type { Role } from "@/lib/auth/roles";
import { DEMO_ACCOUNTS, type DemoLogin } from "@/lib/demo/accounts";
import { env } from "@/lib/env";
import { createServerSupabase } from "@/lib/supabase/server";
import { createServiceSupabase } from "@/lib/supabase/service";

import type { AuthError, LoginInput } from "./schemas";

type Result = { ok: true; role: Role } | { ok: false; code: AuthError };

export async function signIn({ email, password }: LoginInput): Promise<Result> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === "invalid_credentials") return { ok: false, code: "invalid_credentials" };
    if (error.status === 429) return { ok: false, code: "too_many_attempts" };
    return { ok: false, code: "unavailable" };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("auth_user_id", data.user.id)
    .maybeSingle();
  if (profile) return { ok: true, role: profile.role };

  await supabase.auth.signOut({ scope: "local" });
  return { ok: false, code: profileError ? "unavailable" : "no_profile" };
}

export async function signInToDemo(key: DemoLogin): Promise<Result> {
  if (!env.isDemoMode()) return { ok: false, code: "demo_off" };

  const account = DEMO_ACCOUNTS.find((candidate) => candidate.key === key);
  if (!account) return { ok: false, code: "unavailable" };

  const credentials = { email: account.email, password: env.demoAccountPassword() };
  const first = await signIn(credentials);
  if (first.ok || first.code !== "invalid_credentials") return first;

  // Every visitor shares this login and could have changed its password. Put it back and try again.
  return (await repairDemoLogin(credentials)) ? signIn(credentials) : { ok: false, code: "unavailable" };
}

async function repairDemoLogin({ email, password }: LoginInput): Promise<boolean> {
  const service = createServiceSupabase();
  const { data: profile } = await service
    .from("profiles")
    .select("auth_user_id")
    .eq("email", email)
    .eq("is_demo_account", true)
    .maybeSingle();
  if (!profile?.auth_user_id) return false;

  const { error } = await service.auth.admin.updateUserById(profile.auth_user_id, {
    email,
    password,
    email_confirm: true,
  });
  return !error;
}
