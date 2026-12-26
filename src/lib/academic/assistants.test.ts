import { describe, expect, it } from "vitest";

import { confirmedHours, openingBlock, positionState, readHours } from "./assistants";

describe("positionState", () => {
  const now = { isCurrent: true, isFinished: false };
  it("follows the decisions while the semester runs", () => {
    expect(positionState({ status: "submitted", ...now })).toBe("submitted");
    expect(positionState({ status: "chosen", ...now })).toBe("chosen");
    expect(positionState({ status: "approved", ...now })).toBe("running");
  });
  it("is finished only with confirmed hours", () => {
    expect(positionState({ status: "approved", isCurrent: false, isFinished: true })).toBe("finished");
    expect(positionState({ status: "approved", isCurrent: false, isFinished: false })).toBe("over");
  });
  it("closes applications that nobody decided", () => {
    expect(positionState({ status: "submitted", isCurrent: false, isFinished: false })).toBe("over");
    expect(positionState({ status: "chosen", isCurrent: false, isFinished: false })).toBe("over");
  });
  it("keeps a refusal and an early end", () => {
    expect(positionState({ status: "rejected", isCurrent: false, isFinished: false })).toBe("rejected");
    expect(positionState({ status: "ended", ...now })).toBe("ended");
  });
});

describe("openingBlock", () => {
  const now = new Date("2026-03-10T03:00:00Z");
  const open = { problem: null, closesAt: "2026-03-11T03:00:00Z", places: 2, taken: 1 };
  it("lets someone apply who meets the rules", () => {
    expect(openingBlock(open, now)).toBeNull();
  });
  it("names the rule first, then the deadline, then the places", () => {
    expect(openingBlock({ ...open, problem: "grade_too_low", taken: 2 }, now)).toBe("grade_too_low");
    expect(openingBlock({ ...open, closesAt: now.toISOString(), taken: 2 }, now)).toBe("vacancy_closed");
    expect(openingBlock({ ...open, taken: 2 }, now)).toBe("vacancy_full");
  });
});

describe("readHours", () => {
  it("reads whole and half hours with a comma or a point", () => {
    expect(["2", " 1,5 ", "0.5", "12", "3.0"].map(readHours)).toEqual([2, 1.5, 0.5, 12, 3]);
  });
  it("refuses everything else", () => {
    expect(["", "0", "12,5", "1.25", "-2", "dua", "100"].map(readHours)).toEqual(Array(7).fill(null));
  });
});

it("counts only confirmed hours", () => {
  expect(
    confirmedHours([
      { hours: 2, status: "confirmed" },
      { hours: 1.5, status: "confirmed" },
      { hours: 4, status: "pending" },
      { hours: 3, status: "returned" },
    ]),
  ).toBe(3.5);
});
