import { describe, expect, it } from "vitest";

import { sessionType, summarizeSessions, type SessionState } from "./session-strip";

const cells = (states: SessionState[]) =>
  states.map((state, index) => ({ number: index + 1, type: sessionType(index + 1), state, isToday: false }));

describe("sessionType", () => {
  it("puts UTS at 8 and UAS at 16, leaving 14 lectures", () => {
    const types = Array.from({ length: 16 }, (_, index) => sessionType(index + 1));
    expect(types[7]).toBe("uts");
    expect(types[15]).toBe("uas");
    expect(types.filter((type) => type === "lecture")).toHaveLength(14);
  });
});

describe("summarizeSessions", () => {
  it("counts late as attended, and excused as held but not attended", () => {
    expect(summarizeSessions(cells(["present", "late", "excused", "absent"]))).toEqual({ attended: 2, held: 4 });
  });

  it("ignores upcoming, unrecorded, and cancelled sessions", () => {
    expect(summarizeSessions(cells(["present", "unrecorded", "cancelled", "upcoming"]))).toEqual({
      attended: 1,
      held: 1,
    });
  });

  it("leaves exams out of the total", () => {
    expect(summarizeSessions(cells(Array(16).fill("present")))).toEqual({ attended: 14, held: 14 });
  });
});
