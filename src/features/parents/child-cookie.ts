/**
 * Which child a parent looks at. It is only a wish: every page checks it against the parent's own
 * children, so a changed cookie shows nothing new.
 */
export const CHILD_COOKIE = "semesta-child";

export const CHILD_COOKIE_OPTIONS = {
  path: "/parent",
  sameSite: "lax",
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
} as const;
