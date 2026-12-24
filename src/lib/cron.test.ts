import { describe, expect, it } from "vitest";

import { isCronRequest } from "./cron";

describe("isCronRequest", () => {
  it("accepts only the exact secret", () => {
    expect(isCronRequest("Bearer rahasia", "rahasia")).toBe(true);
    expect(isCronRequest("Bearer salah", "rahasia")).toBe(false);
    expect(isCronRequest("rahasia", "rahasia")).toBe(false);
    expect(isCronRequest(null, "rahasia")).toBe(false);
  });

  it("refuses everyone while no secret is set", () => {
    expect(isCronRequest("Bearer ", "")).toBe(false);
    expect(isCronRequest("Bearer undefined", undefined)).toBe(false);
  });
});
