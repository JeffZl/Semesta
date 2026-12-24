import { describe, expect, it } from "vitest";

import {
  canCancelRegistration,
  eventState,
  hasCertificate,
  isCheckInOpen,
  readCertificateCode,
  showCertificateCode,
} from "./events";

const at = (time: string) => new Date(`2026-12-24T${time}:00+07:00`);
const event = {
  startsAt: at("13:00").toISOString(),
  endsAt: at("15:00").toISOString(),
  registrationClosesAt: at("10:00").toISOString(),
  quota: 2,
  taken: 1,
};
const waiting = { checkedInAt: null };
const present = { checkedInAt: at("13:05").toISOString() };

describe("eventState", () => {
  it("takes registrations until the deadline or until it is full", () => {
    expect(eventState(event, null, at("09:59"))).toBe("open");
    expect(eventState(event, null, at("10:00"))).toBe("closed");
    expect(eventState({ ...event, taken: 2 }, null, at("09:00"))).toBe("full");
    // The deadline is the clearer reason once it has passed.
    expect(eventState({ ...event, taken: 2 }, null, at("11:00"))).toBe("closed");
    expect(eventState(event, null, at("15:00"))).toBe("over");
  });

  it("follows someone with a place from registering to the end", () => {
    expect(eventState(event, waiting, at("11:59"))).toBe("registered");
    expect(eventState(event, waiting, at("12:00"))).toBe("check_in");
    expect(eventState(event, waiting, at("14:59"))).toBe("check_in");
    expect(eventState(event, waiting, at("15:00"))).toBe("missed");
    for (const time of ["13:05", "15:00"]) expect(eventState(event, present, at(time))).toBe("attended");
  });

  it("keeps a place in a full event", () => {
    expect(eventState({ ...event, taken: 2 }, waiting, at("09:00"))).toBe("registered");
  });
});

it("opens check-in an hour before the start, and closes it at the end", () => {
  const open = ["11:59", "12:00", "13:00", "14:59", "15:00"].map((time) => isCheckInOpen(event, at(time)));
  expect(open).toEqual([false, true, true, true, false]);
});

it("lets people give up a place only before the deadline, and not after checking in", () => {
  expect(canCancelRegistration(event, waiting, at("09:59"))).toBe(true);
  expect(canCancelRegistration(event, waiting, at("10:00"))).toBe(false);
  expect(canCancelRegistration(event, present, at("09:00"))).toBe(false);
  expect(canCancelRegistration(event, null, at("09:00"))).toBe(false);
});

it("gives a certificate only to people who came, after the end", () => {
  expect(hasCertificate(event, present, at("14:59"))).toBe(false);
  expect(hasCertificate(event, present, at("15:00"))).toBe(true);
  expect(hasCertificate(event, waiting, at("16:00"))).toBe(false);
  expect(hasCertificate(event, null, at("16:00"))).toBe(false);
});

describe("certificate codes", () => {
  it("reads a code the way people type it", () => {
    expect(readCertificateCode(" 7kqm-2xwb 9tra ")).toBe("7KQM2XWB9TRA");
    expect(showCertificateCode("7KQM2XWB9TRA")).toBe("7KQM-2XWB-9TRA");
    expect(readCertificateCode(showCertificateCode("7KQM2XWB9TRA"))).toBe("7KQM2XWB9TRA");
  });

  it("refuses text that cannot be a code", () => {
    for (const text of ["", "7KQM", "7KQM2XWB9TRA7", "7KQM2XWB9TR0", "7KQM2XWB9TRI", "'; drop table", "７KQM2XWB9TRA"])
      expect(readCertificateCode(text), text).toBeNull();
  });
});
