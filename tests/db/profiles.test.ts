import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createTestUser, removeTestUsers, server, visitor, type TestUser } from "./helpers";

const DENIED = "42501";

let student: TestUser;
let lecturer: TestUser;
let parent: TestUser;
let admin: TestUser;
let stranger: TestUser;

beforeAll(async () => {
  [student, lecturer, parent, admin, stranger] = await Promise.all([
    createTestUser("student"),
    createTestUser("lecturer"),
    createTestUser("parent"),
    createTestUser("admin"),
    createTestUser(null),
  ]);
});

afterAll(removeTestUsers);

describe("reading profiles", () => {
  it("is refused without a login", async () => {
    const { data, error } = await visitor().from("profiles").select("id");
    expect(data).toBeNull();
    expect(error?.code).toBe(DENIED);
  });

  it("shows students, lecturers, and parents only their own row", async () => {
    for (const user of [student, lecturer, parent]) {
      const { data, error } = await user.client.from("profiles").select("id");
      expect(error).toBeNull();
      expect(data).toEqual([{ id: user.profileId }]);
    }
  });

  it("shows admins everyone", async () => {
    const { data } = await admin.client.from("profiles").select("id");
    const ids = data?.map((row) => row.id);
    expect(ids).toEqual(expect.arrayContaining([student, lecturer, parent, admin].map((user) => user.profileId)));
  });

  it("shows nothing to a login without a profile", async () => {
    const { data, error } = await stranger.client.from("profiles").select("id");
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });
});

describe("writing profiles", () => {
  it("nobody can change their own role, owner, or demo flags", async () => {
    for (const user of [student, admin]) {
      for (const change of [{ role: "admin" as const }, { is_owner: true }, { is_demo_account: true }]) {
        const { error } = await user.client.from("profiles").update(change).eq("id", user.profileId!);
        expect(error?.code).toBe(DENIED);
      }
    }
    const { data } = await server.from("profiles").select("role, is_owner").eq("id", student.profileId!).single();
    expect(data).toEqual({ role: "student", is_owner: false });
  });

  it("nobody can add or delete a profile", async () => {
    const added = await stranger.client
      .from("profiles")
      .insert({ auth_user_id: stranger.authUserId, email: stranger.email, role: "admin", full_name: "Test" });
    expect(added.error?.code).toBe(DENIED);

    const deleted = await admin.client.from("profiles").delete().eq("id", student.profileId!);
    expect(deleted.error?.code).toBe(DENIED);
  });

  it("even the server cannot make a public or non-admin owner", async () => {
    const notAdmin = await server.from("profiles").update({ is_owner: true }).eq("id", student.profileId!);
    expect(notAdmin.error?.message).toContain("profiles_owner_is_admin");

    const shared = await server
      .from("profiles")
      .update({ is_owner: true, is_demo_account: true })
      .eq("id", admin.profileId!);
    expect(shared.error?.message).toContain("profiles_owner_is_not_public");
  });
});

describe("helper functions", () => {
  it("return the caller's own role and profile", async () => {
    expect((await lecturer.client.rpc("current_role_name")).data).toBe("lecturer");
    expect((await lecturer.client.rpc("current_profile_id")).data).toBe(lecturer.profileId);
    expect((await stranger.client.rpc("current_role_name")).data).toBeNull();
  });

  it("cannot be called without a login", async () => {
    expect((await visitor().rpc("current_role_name")).error?.code).toBe(DENIED);
    expect((await visitor().rpc("current_profile_id")).error?.code).toBe(DENIED);
  });
});
