import { redirect } from "next/navigation";

import { homePath } from "@/lib/auth/roles";
import { getProfile } from "@/lib/auth/session";

export default async function RootPage() {
  const profile = await getProfile();
  redirect(profile ? homePath(profile.role) : "/login");
}
