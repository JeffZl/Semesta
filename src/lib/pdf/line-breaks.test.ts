import { describe, expect, it } from "vitest";

import { breakWord } from "./line-breaks";

describe("breakWord", () => {
  it("keeps Indonesian and English words whole", () => {
    expect(breakWord("Perkuliahan")).toEqual(["Perkuliahan"]);
    expect(breakWord(null)).toEqual([""]);
  });

  it("breaks between Chinese characters, but not around punctuation or inside UTS", () => {
    expect(breakWord("期中考试，")).toEqual(["期", "中", "考", "试，"]);
    expect(breakWord("UTS（期中）前")).toEqual(["UTS", "（期", "中）", "前"]);
  });
});
