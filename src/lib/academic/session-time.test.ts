import { describe, expect, it } from "vitest";

import { canJoin, nextSession, sessionPhase } from "./session-time";

const session = { startsAt: "2026-12-24T06:00:00Z", endsAt: "2026-12-24T08:30:00Z", isCancelled: false };
const at = (time: string) => new Date(`2026-12-24T${time}Z`);

describe("sessionPhase and canJoin", () => {
  it.each([
    ["05:44:59", "upcoming", false],
    ["05:45:00", "upcoming", true],
    ["06:00:00", "live", true],
    ["08:29:59", "live", true],
    ["08:30:00", "over", false],
  ])("at %s it is %s, join %s", (time, phase, join) => {
    expect(sessionPhase(session, at(time))).toBe(phase);
    expect(canJoin(session, at(time))).toBe(join);
  });

  it("can never join a cancelled session", () => {
    expect(sessionPhase({ ...session, isCancelled: true }, at("06:30:00"))).toBe("cancelled");
    expect(canJoin({ ...session, isCancelled: true }, at("06:30:00"))).toBe(false);
  });
});

describe("nextSession", () => {
  const later = { startsAt: "2026-12-24T09:00:00Z", endsAt: "2026-12-24T10:00:00Z", isCancelled: false };

  it("is the running session, then the next one, then nothing", () => {
    expect(nextSession([later, session], at("06:30:00"))).toBe(session);
    expect(nextSession([later, session], at("08:30:00"))).toBe(later);
    expect(nextSession([later, session], at("10:00:00"))).toBeUndefined();
  });

  it("skips cancelled sessions", () => {
    expect(nextSession([{ ...session, isCancelled: true }, later], at("05:00:00"))).toBe(later);
  });
});
