import { createClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

import { assertDevelopmentProject, loadEnv, requireEnv } from "../../scripts/lib/env.mjs";
import { removeTestRows } from "./cleanup";

export default async function setup() {
  loadEnv();
  assertDevelopmentProject();
  const server = createClient<Database>(requireEnv("NEXT_PUBLIC_SUPABASE_URL"), requireEnv("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  await removeTestRows(server);
  return async () => {
    await removeTestRows(server);
  };
}
