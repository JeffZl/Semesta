import "server-only";

import { getChildSchedule, getChosenChild } from "@/features/parents/queries";
import { addDays, atJakarta } from "@/lib/academic/dates";
import type { Role } from "@/lib/auth/roles";

import { getActiveSemester, getSchedule } from "./queries";
import type { ScheduleEntry } from "./types";

/** A moved session can fall just outside the semester. */
const MARGIN_DAYS = 14;

/** Every session of the active semester for this person, or for the chosen child of a parent. */
export async function getSemesterSchedule(role: Role): Promise<ScheduleEntry[]> {
  if (role === "admin") return [];
  const semester = await getActiveSemester();
  if (!semester) return [];
  const from = atJakarta(addDays(semester.starts_on, -MARGIN_DAYS), "00:00");
  const to = atJakarta(addDays(semester.ends_on, MARGIN_DAYS), "00:00");
  if (role !== "parent") return getSchedule(from, to);
  const child = await getChosenChild();
  return child ? getChildSchedule(child.id, from, to) : [];
}
