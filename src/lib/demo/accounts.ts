import type { Role } from "@/lib/auth/roles";

import accounts from "./accounts.json";

export type DemoKey = "student" | "freshman" | "finalStudent" | "graduate" | "parent" | "lecturer" | "admin";
export type DemoAccount = { key: DemoKey; email: string; role: Role; fullName: string };

export const DEMO_ACCOUNTS = accounts as readonly DemoAccount[];

/** Accounts with a login button, in this order. */
export const DEMO_LOGINS = [
  "student",
  "freshman",
  "finalStudent",
  "graduate",
  "parent",
  "lecturer",
  "admin",
] as const satisfies readonly DemoKey[];
export type DemoLogin = (typeof DEMO_LOGINS)[number];
