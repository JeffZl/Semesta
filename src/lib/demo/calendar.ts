import { addDays, type IsoDate } from "@/lib/academic/dates";
import { SEMESTER_WEEKS, SHORT_WEEKS } from "@/lib/academic/semester";

import type { Localized } from "./curriculum";

export type CalendarKind =
  "registration" | "krs" | "lectures" | "uts" | "uas" | "grades" | "thesis_defense" | "graduation" | "holiday";

type Entry = { kind: CalendarKind; title: Localized; startsOn: IsoDate; endsOn: IsoDate };

export const KRS_OPENS_DAYS_BEFORE = 14;
export const SHORT_KRS_OPENS_DAYS_BEFORE = 7;
const REGISTRATION_OPENS_DAYS_BEFORE = 21;

/** The Monday of a teaching week. */
const week = (startsOn: IsoDate, number: number) => addDays(startsOn, (number - 1) * 7);

export function semesterCalendar(startsOn: IsoDate): Entry[] {
  const graduation = addDays(week(startsOn, SEMESTER_WEEKS + 2), 5);
  return [
    {
      kind: "registration",
      title: { id: "Registrasi dan pembayaran", en: "Registration and payment", zh: "注册与缴费" },
      startsOn: addDays(startsOn, -REGISTRATION_OPENS_DAYS_BEFORE),
      endsOn: addDays(startsOn, -1),
    },
    {
      kind: "krs",
      title: { id: "Pengisian KRS", en: "KRS (Course Registration)", zh: "KRS（选课）" },
      startsOn: addDays(startsOn, -KRS_OPENS_DAYS_BEFORE),
      endsOn: addDays(startsOn, -1),
    },
    {
      kind: "lectures",
      title: { id: "Perkuliahan sebelum UTS", en: "Lectures before UTS", zh: "UTS 前授课" },
      startsOn,
      endsOn: addDays(week(startsOn, 8), -1),
    },
    {
      kind: "uts",
      title: { id: "Ujian Tengah Semester (UTS)", en: "UTS (Midterm exams)", zh: "UTS（期中考试）" },
      startsOn: week(startsOn, 8),
      endsOn: addDays(week(startsOn, 8), 5),
    },
    {
      kind: "lectures",
      title: { id: "Perkuliahan setelah UTS", en: "Lectures after UTS", zh: "UTS 后授课" },
      startsOn: week(startsOn, 9),
      endsOn: addDays(week(startsOn, 16), -1),
    },
    {
      kind: "thesis_defense",
      title: { id: "Periode sidang skripsi", en: "Thesis defense period", zh: "论文答辩期" },
      startsOn: week(startsOn, 14),
      endsOn: addDays(week(startsOn, 17), 4),
    },
    {
      kind: "uas",
      title: { id: "Ujian Akhir Semester (UAS)", en: "UAS (Final exams)", zh: "UAS（期末考试）" },
      startsOn: week(startsOn, 16),
      endsOn: addDays(week(startsOn, 16), 5),
    },
    {
      kind: "grades",
      title: { id: "Pengumuman nilai", en: "Grades published", zh: "成绩公布" },
      startsOn: week(startsOn, 17),
      endsOn: addDays(week(startsOn, SEMESTER_WEEKS), 4),
    },
    {
      kind: "graduation",
      title: { id: "Wisuda", en: "Graduation ceremony", zh: "毕业典礼" },
      startsOn: graduation,
      endsOn: graduation,
    },
  ];
}

/**
 * A semester antara has two sessions a week, no registration fee, and its exams at the end of week 4 and 8. The wisuda
 * of the genap before it is at its end.
 */
export function shortCalendar(startsOn: IsoDate): Entry[] {
  const last = week(startsOn, SHORT_WEEKS);
  const middle = week(startsOn, SHORT_WEEKS / 2);
  return [
    {
      kind: "krs",
      title: { id: "Pengisian KRS semester antara", en: "KRS for the short semester", zh: "短学期 KRS（选课）" },
      startsOn: addDays(startsOn, -SHORT_KRS_OPENS_DAYS_BEFORE),
      endsOn: addDays(startsOn, -1),
    },
    {
      kind: "lectures",
      title: { id: "Kuliah semester antara sebelum UTS", en: "Short semester before UTS", zh: "短学期 UTS 前授课" },
      startsOn,
      endsOn: addDays(middle, 1),
    },
    {
      kind: "uts",
      title: { id: "UTS semester antara", en: "UTS of the short semester", zh: "短学期 UTS（期中考试）" },
      startsOn: addDays(middle, 2),
      endsOn: addDays(middle, 4),
    },
    {
      kind: "lectures",
      title: { id: "Kuliah semester antara setelah UTS", en: "Short semester after UTS", zh: "短学期 UTS 后授课" },
      startsOn: addDays(middle, 7),
      endsOn: addDays(last, 1),
    },
    {
      kind: "uas",
      title: { id: "UAS semester antara", en: "UAS of the short semester", zh: "短学期 UAS（期末考试）" },
      startsOn: addDays(last, 2),
      endsOn: addDays(last, 4),
    },
    {
      kind: "graduation",
      title: { id: "Wisuda", en: "Graduation ceremony", zh: "毕业典礼" },
      startsOn: addDays(last, 5),
      endsOn: addDays(last, 5),
    },
  ];
}

/** National holidays that fall on the same day every year. */
const HOLIDAYS: readonly [monthDay: string, title: Localized][] = [
  ["01-01", { id: "Tahun Baru", en: "New Year's Day", zh: "元旦" }],
  ["05-01", { id: "Hari Buruh", en: "Labor Day", zh: "劳动节" }],
  ["06-01", { id: "Hari Lahir Pancasila", en: "Pancasila Day", zh: "潘查希拉日" }],
  ["08-17", { id: "Hari Kemerdekaan", en: "Independence Day", zh: "独立日" }],
  ["12-25", { id: "Hari Natal", en: "Christmas Day", zh: "圣诞节" }],
];

export function holidaysBetween(from: IsoDate, to: IsoDate): Entry[] {
  const years: number[] = [];
  for (let year = Number(from.slice(0, 4)); year <= Number(to.slice(0, 4)); year += 1) years.push(year);

  return years.flatMap((year) =>
    HOLIDAYS.map(([monthDay, title]) => {
      const date = `${year}-${monthDay}`;
      return { kind: "holiday" as const, title, startsOn: date, endsOn: date };
    }).filter(({ startsOn }) => startsOn >= from && startsOn <= to),
  );
}
