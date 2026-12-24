import { describe, expect, it } from "vitest";

import { announcementSchema, LEARNING_ERRORS, materialSchema, reviewSchema } from "./schemas";
import messages from "../../../messages/id.json" with { type: "json" };

const ID = "00000000-0000-4000-a000-000000000001";

describe("reviewSchema", () => {
  const score = (value: string) => reviewSchema.safeParse({ submissionId: ID, score: value, feedback: "" }).data?.score;
  it.each([
    ["0", 0],
    ["87,5", 87.5],
    ["87.25", 87.25],
    ["100", 100],
    ["100,5", undefined],
    ["-1", undefined],
    ["1e2", undefined],
    ["", undefined],
  ])("reads %j as %s", (text, expected) => {
    expect(score(text)).toBe(expected);
  });
});

describe("materialSchema", () => {
  const issues = (url: string, source = "link") =>
    materialSchema
      .safeParse({ materialId: null, sessionId: ID, title: "Materi", source, url, isPublished: true })
      .error?.issues.map(({ message }) => message);
  it("accepts only full https links", () => {
    expect(issues("https://example.com/a")).toBeUndefined();
    expect(issues("", "file")).toBeUndefined();
    for (const url of ["http://example.com", "javascript:alert(1)", "example.com", ""]) {
      expect(issues(url)).toEqual(["link_invalid"]);
    }
  });
});

describe("announcementSchema", () => {
  it("needs a target unless it is for everyone", () => {
    const parse = (scope: string) =>
      announcementSchema.safeParse({ scope, targetId: "", title: "a", body: "b" }).success;
    expect([parse("all"), parse("program"), parse("class")]).toEqual([true, false, false]);
  });
});

it("has a text for every error", () => {
  expect(Object.keys(messages.errors.learning).sort()).toEqual([...LEARNING_ERRORS].sort());
});
