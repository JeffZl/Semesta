import { describe, expect, it } from "vitest";

import { localized } from "./localized";

describe("localized", () => {
  it("uses the language, or Indonesian when it is missing", () => {
    expect(localized({ id: "Basis Data", en: "Databases", zh: "数据库" }, "zh")).toBe("数据库");
    expect(localized({ id: "Basis Data", en: "" }, "en")).toBe("Basis Data");
  });

  it("is empty for anything that is not a name", () => {
    expect(localized(null, "id")).toBe("");
    expect(localized(["id"], "id")).toBe("");
  });
});
