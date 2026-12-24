import type { Database } from "@/lib/supabase/database.types";

export type Role = Database["public"]["Enums"]["user_role"];

export const ROLES = ["student", "lecturer", "parent", "admin"] as const satisfies readonly Role[];

export const homePath = (role: Role): `/${Role}` => `/${role}`;
