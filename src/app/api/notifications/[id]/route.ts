import { cookies } from "next/headers";
import { z } from "zod";

import { CHILD_COOKIE, CHILD_COOKIE_OPTIONS } from "@/features/parents/child-cookie";
import { getProfile } from "@/lib/auth/session";
import { homePath } from "@/lib/auth/roles";
import { createServerSupabase } from "@/lib/supabase/server";

/** Marks one of the person's own notifications as read, then opens the page it is about. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const go = (path: string) =>
    new Response(null, { status: 303, headers: { location: path, "cache-control": "private, no-store" } });
  const profile = await getProfile();
  if (!profile) return go("/login");

  const home = homePath(profile.role);
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return go(home);
  const supabase = await createServerSupabase();
  const { data } = await supabase.from("notifications").select("href, read_at").eq("id", id).maybeSingle();
  if (!data) return go(home);
  if (!data.read_at) {
    const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id);
    if (error) console.error("Could not mark a notification as read:", error.message);
  }
  const target = new URL(data.href ?? home, request.url);
  // A message about another child also changes which child the pages show.
  const child = z.uuid().safeParse(target.searchParams.get("child"));
  if (profile.role === "parent" && child.success) {
    (await cookies()).set(CHILD_COOKIE, child.data, CHILD_COOKIE_OPTIONS);
    target.searchParams.delete("child");
  }
  // Only pages of this site, whatever the row says.
  return go(target.origin === new URL(request.url).origin ? `${target.pathname}${target.search}` : home);
}
