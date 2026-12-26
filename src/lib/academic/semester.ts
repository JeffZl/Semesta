import { addDays, daysBetween, mondayOf, type IsoDate, type Weekday } from "./dates";
import { SESSION_COUNT } from "./session-strip";

/** The two semesters of study in a year. */
export type RegularTerm = "ganjil" | "genap";
/** Semester antara comes after genap. It is short, only for retakes, and not a semester of study. */
export type Term = RegularTerm | "antara";
export const TERMS = ["ganjil", "genap", "antara"] as const satisfies readonly Term[];

/** Sixteen weeks of sessions, then two weeks to finish and publish grades. */
export const TEACHING_WEEKS = SESSION_COUNT;
export const SEMESTER_WEEKS = TEACHING_WEEKS + 2;
/** The same 16 sessions, two a week. */
export const SHORT_WEEKS = SESSION_COUNT / 2;
export const teachingWeeks = (term: Term): number => (term === "antara" ? SHORT_WEEKS : TEACHING_WEEKS);
/** From the start of one semester to the start of the next. */
export const WEEKS_BETWEEN_STARTS = 26;

const year = (date: IsoDate) => Number(date.slice(0, 4));
const month = (date: IsoDate) => Number(date.slice(5, 7));

/** July to December is ganjil, January to June is genap. */
export const termOfStart = (startsOn: IsoDate): RegularTerm => (month(startsOn) >= 7 ? "ganjil" : "genap");

/** The first year of the academic year, such as 2026 for 2026/2027. */
export const academicYearOfStart = (startsOn: IsoDate): number =>
  termOfStart(startsOn) === "ganjil" ? year(startsOn) : year(startsOn) - 1;

export const academicYearLabel = (firstYear: number): string => `${firstYear}/${firstYear + 1}`;

/** Which semester a student is in, counting from 1. A semester antara still belongs to the genap before it. */
export const studentSemester = (entryYear: number, academicYear: number, term: Term): number =>
  (academicYear - entryYear) * 2 + (term === "ganjil" ? 1 : 2);

/** Week 1 is the first teaching week. 0 and below come before the semester. */
export const weekNumber = (startsOn: IsoDate, date: IsoDate): number => Math.floor(daysBetween(startsOn, date) / 7) + 1;

/** One session a week, always on the same weekday. */
export const sessionDate = (startsOn: IsoDate, weekday: Weekday, number: number): IsoDate =>
  addDays(startsOn, (number - 1) * 7 + weekday - 1);

/** Two sessions a week in a semester antara: the odd ones on the first day, the even ones on the second. */
export const shortSessionDate = (
  startsOn: IsoDate,
  weekdays: readonly [first: Weekday, second: Weekday],
  number: number,
): IsoDate => addDays(startsOn, Math.floor((number - 1) / 2) * 7 + weekdays[(number - 1) % 2]! - 1);

/** The Monday a semester started, if `today` falls in the given week of it. */
export const semesterStartFor = (today: IsoDate, week: number): IsoDate => addDays(mondayOf(today), (1 - week) * 7);
