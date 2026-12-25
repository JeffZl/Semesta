import { describe, expect, it } from "vitest";

import { openSlotsSchema } from "./schemas";

const slots = {
  date: "2026-12-31",
  startTime: "10:00",
  minutes: "30",
  count: "3",
  mode: "onsite",
  room: "A201",
  meetingUrl: "",
};
const problem = (change: Partial<typeof slots>) =>
  openSlotsSchema.safeParse({ ...slots, ...change }).error?.issues[0]?.message;

describe("openSlotsSchema", () => {
  it("reads the numbers of the form", () => {
    expect(openSlotsSchema.parse(slots)).toMatchObject({ minutes: 30, count: 3 });
  });

  it.each([
    [{ date: "" }, "date_required"],
    [{ startTime: "25:00" }, "time_required"],
    [{ minutes: "25" }, "invalid_slots"],
    [{ count: "9" }, "invalid_slots"],
    [{ count: "" }, "invalid_slots"],
    [{ startTime: "23:00" }, "invalid_time"],
    [{ room: " " }, "room_required"],
    [{ mode: "online" }, "meeting_url_required"],
    [{ mode: "online", meetingUrl: "http://example.com" }, "meeting_url_required"],
  ])("refuses %o with %s", (change, code) => {
    expect(problem(change)).toBe(code);
  });
});
