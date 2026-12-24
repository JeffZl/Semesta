import type { CookieOptionsWithName } from "@supabase/ssr";

/** The session is only read on the server, so page scripts cannot reach it. */
export const SESSION_COOKIE: CookieOptionsWithName = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
};
