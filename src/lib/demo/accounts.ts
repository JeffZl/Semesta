import type { Role } from "@/lib/auth/roles";

import accounts from "./accounts.json";

export type DemoKey = "student" | "finalStudent" | "parent" | "lecturer" | "admin";
export type DemoAccount = { key: DemoKey; email: string; role: Role; fullName: string };

export const DEMO_ACCOUNTS = accounts as readonly DemoAccount[];

/**
 * Accounts with a login button. Add "finalStudent" in Phase 7 and "parent" in Phase 8,
 * when their pages exist.
 */
export const DEMO_LOGINS = ["student", "lecturer", "admin"] as const satisfies readonly DemoKey[];
export type DemoLogin = (typeof DEMO_LOGINS)[number];
