import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { env } from "@/lib/env";

import { SESSION_COOKIE } from "./cookies";
import type { Database } from "./database.types";

/** Acts as the signed-in visitor. Row Level Security applies. */
export async function createServerSupabase() {
  const store = await cookies();

  return createServerClient<Database>(env.supabaseUrl(), env.supabasePublishableKey(), {
    cookieOptions: SESSION_COOKIE,
    cookies: {
      getAll: () => store.getAll(),
      setAll: (values) => {
        try {
          for (const { name, value, options } of values) store.set(name, value, options);
        } catch {
          // Server Components cannot set cookies. The proxy has already refreshed the session.
        }
      },
    },
  });
}
