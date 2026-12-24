import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";

import { createServerSupabase } from "@/lib/supabase/server";

import { homePath, type Role } from "./roles";

const EXPIRED_OR_INVALID_TOKEN = /^PGRST30/;

/** The signed-in person, or null. Read once per request. */
export const getProfile = cache(async () => {
  const supabase = await createServerSupabase();
  const { data: session } = await supabase.auth.getClaims();
  if (!session) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("id, role, full_name, is_owner, is_demo_account")
    .eq("auth_user_id", session.claims.sub)
    .maybeSingle();
  if (error) {
    if (EXPIRED_OR_INVALID_TOKEN.test(error.code)) return null;
    throw new Error(`Could not read the profile: ${error.code}`);
  }
  return data;
});

export type Profile = NonNullable<Awaited<ReturnType<typeof getProfile>>>;

/** Call in every page and layout of a role. Others are sent to their own home page. */
export async function requireRole(role: Role): Promise<Profile> {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  if (profile.role !== role) redirect(homePath(profile.role));
  return profile;
}
