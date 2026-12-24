"use server";

import { redirect } from "next/navigation";

import { forgetDevice } from "@/features/push/device";
import { homePath } from "@/lib/auth/roles";
import { createServerSupabase } from "@/lib/supabase/server";

import { demoLoginSchema, isAuthError, loginSchema, type AuthError } from "./schemas";
import { signIn, signInToDemo } from "./sign-in";

type Failure = { ok: false; code: AuthError };

export async function login(input: unknown): Promise<Failure> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    const code = parsed.error.issues[0]?.message;
    return { ok: false, code: isAuthError(code) ? code : "invalid_credentials" };
  }

  const result = await signIn(parsed.data);
  if (!result.ok) return result;
  await forgetDevice();
  redirect(homePath(result.role));
}

/** Signs in to a shared demo account. The password never leaves the server. */
export async function loginToDemo(key: unknown): Promise<Failure> {
  const parsed = demoLoginSchema.safeParse(key);
  if (!parsed.success) return { ok: false, code: "unavailable" };

  const result = await signInToDemo(parsed.data);
  if (!result.ok) return result;
  await forgetDevice();
  redirect(homePath(result.role));
}

export async function logout(): Promise<void> {
  const supabase = await createServerSupabase();
  // "local" ends only this session. The default would sign out every visitor sharing the account.
  await supabase.auth.signOut({ scope: "local" });
  await forgetDevice();
  redirect("/login");
}
