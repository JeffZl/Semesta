import { describe, expect, it } from "vitest";

import { initials } from "./initials";

describe("initials", () => {
  it.each([
    ["Raka Pratama", "RP"],
    ["Dr. Sari Wulandari", "SW"],
    ["Alya Permata, M.M.", "AP"],
    ["Budi", "B"],
    ["", ""],
  ])("shortens %s to %s", (name, short) => {
    expect(initials(name)).toBe(short);
  });
});
