import { describe, expect, it } from "vitest";

import { negotiateLocale, resolveLocale } from "./locales";

describe("negotiateLocale", () => {
  it.each([
    [null, "id"],
    ["", "id"],
    ["fr-FR,de;q=0.8", "id"],
    ["en-US,en;q=0.9", "en"],
    ["zh-CN,zh;q=0.9,en;q=0.8", "zh"],
    ["fr;q=0.9,en;q=0.4,zh;q=0.7", "zh"],
    ["en;q=0,id;q=0.1", "id"],
    ["*", "id"],
  ])("%s becomes %s", (header, expected) => {
    expect(negotiateLocale(header)).toBe(expected);
  });
});

describe("resolveLocale", () => {
  it("prefers the saved choice over the browser", () => {
    expect(resolveLocale("zh", "en")).toBe("zh");
  });

  it("ignores a cookie with an unknown language", () => {
    expect(resolveLocale("../../etc", "en")).toBe("en");
  });
});
