import "server-only";

import type { NavKey } from "@/components/app-shell/navigation";
import type { Profile } from "@/lib/auth/session";
import { env } from "@/lib/env";

import { isFirstYear } from "./queries";

/** Pages that this person has no use for. They are left out of the menus, and closed on the server as well. */
export async function hiddenPages(profile: Profile): Promise<NavKey[]> {
  return [
    ...(env.isDemoMode() ? [] : ["demo" as const]),
    ...(profile.role === "student" && !(await isFirstYear()) ? ["firstYear" as const] : []),
  ];
}
