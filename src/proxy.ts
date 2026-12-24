import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { env } from "@/lib/env";
import { SESSION_COOKIE } from "@/lib/supabase/cookies";

/**
 * Refreshes an expired session before the page renders, because Server Components cannot set cookies.
 * This is not the permission check: every page and action checks the role itself.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(env.supabaseUrl(), env.supabasePublishableKey(), {
    cookieOptions: SESSION_COOKIE,
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (values, headers) => {
        for (const { name, value } of values) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of values) response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
      },
    },
  });
  await supabase.auth.getClaims();

  return response;
}

export const config = {
  // Files that are the same for everyone need no session.
  matcher: ["/((?!_next/static|_next/image|fonts/|icons/|sw.js|manifest.webmanifest|offline|favicon.ico).*)"],
};
