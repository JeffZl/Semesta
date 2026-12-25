import { describe, expect, it } from "vitest";

import { isReadyToPublish, missingForPublishing, toLines } from "./syllabus";

describe("toLines", () => {
  it("keeps the order and leaves out empty lines", () => {
    expect(toLines(" Pertama \r\n\n  Kedua\n   \nKetiga")).toEqual(["Pertama", "Kedua", "Ketiga"]);
    expect(toLines(" \n ")).toEqual([]);
  });
});

describe("publishing an RPS", () => {
  const lectures = [1, 2, 3].map((number) => ({ number, topic: `Topik ${number}` }));
  const full = { description: "Tentang basis data", outcomes: ["Merancang tabel"], lectures };

  it("needs a description, an outcome, and every topic", () => {
    expect(isReadyToPublish(full)).toBe(true);
    expect(isReadyToPublish({ ...full, description: "  " })).toBe(false);
    expect(isReadyToPublish({ ...full, outcomes: [] })).toBe(false);
  });

  it("names the lectures without a topic", () => {
    const some = [
      { number: 1, topic: "Ada" },
      { number: 2, topic: " " },
      { number: 9, topic: "" },
    ];
    expect(missingForPublishing({ ...full, lectures: some })).toEqual({
      description: false,
      outcomes: false,
      topics: [2, 9],
    });
  });
});
