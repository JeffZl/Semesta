import { describe, expect, it } from "vitest";

import { ROLES } from "@/lib/auth/roles";

import { NAVIGATION, navHref, navKeyForPath, navKeys } from "./navigation";

describe.each(ROLES)("%s navigation", (role) => {
  it("reaches every bottom bar item from the sidebar too", () => {
    expect(navKeys(role)).toEqual(expect.arrayContaining([...NAVIGATION[role].bottom]));
  });

  it("has no repeated address", () => {
    const addresses = navKeys(role).map((key) => navHref(role, key));
    expect(new Set(addresses).size).toBe(addresses.length);
  });

  it("finds each item from its address", () => {
    for (const key of navKeys(role)) expect(navKeyForPath(role, navHref(role, key))).toBe(key);
  });
});

describe("navKeyForPath", () => {
  it("keeps the parent item for deeper pages", () => {
    expect(navKeyForPath("student", "/student/classes/123/materials")).toBe("classes");
  });

  it("ignores unknown pages and other roles", () => {
    expect(navKeyForPath("student", "/student/unknown")).toBeUndefined();
    expect(navKeyForPath("student", "/admin/users")).toBeUndefined();
  });
});
