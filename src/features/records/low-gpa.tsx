import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { Person } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import type { KrsRow } from "@/features/krs/queries";
import { isLowGpa } from "@/lib/academic/grades";

import { getAdviseeGpas, getOwnStudentId, getRecord } from "./queries";

const GPA = { minimumFractionDigits: 2, maximumFractionDigits: 2 } as const;

/** On the home page of a student whose latest IPS is below 2.00. Usually nothing. */
export async function LowGpaCallout({ profileId }: { profileId: string }) {
  const studentId = await getOwnStudentId(profileId);
  const record = studentId ? await getRecord(studentId) : null;
  const latest = record?.semesters.find(({ gpa, term }) => gpa !== null && term !== "antara");
  if (!latest || !isLowGpa(latest.gpa)) return null;
  const t = await getTranslations("grades");
  const names = await getTranslations("semester");
  const format = await getFormatter();
  const { term, year } = latest;
  return (
    <section className="flex flex-col gap-3 rounded-md border bg-surface p-4 md:flex-row md:items-center md:justify-between">
      <p className="max-w-[70ch]">
        {t("low.student", {
          semester: names("name", { term: names(`terms.${term}`), year }),
          ips: format.number(latest.gpa!, GPA),
          advisor: record!.student.advisor ?? t("low.advisor"),
        })}
      </p>
      <Button asChild className="self-start md:self-auto">
        <Link href="/student/grades">{t("open")}</Link>
      </Button>
    </section>
  );
}

/** For advisors: which of their students had an IPS below 2.00 in their latest semester. */
export async function LowGpaAdvisees({ advisees }: { advisees: readonly KrsRow[] }) {
  const gpas = await getAdviseeGpas();
  const low = advisees.flatMap((row) => {
    const latest = gpas.get(row.studentId);
    return latest && isLowGpa(latest.gpa) ? [{ ...row, gpa: latest.gpa }] : [];
  });
  if (low.length === 0) return null;
  const t = await getTranslations("grades");
  const format = await getFormatter();
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t("low.advisees")}</h2>
      <ul className="divide-y rounded-md border bg-surface">
        {low.map((row) => (
          <li key={row.studentId} className="flex items-center justify-between gap-4 px-4 py-2">
            <Person name={row.name}>
              <Link
                href={`/lecturer/guidance/${row.studentId}/grades`}
                className="inline-flex min-h-11 min-w-11 items-center font-medium underline-offset-4 hover:underline"
              >
                {row.name}
              </Link>
            </Person>
            <span className="font-bold text-absent tabular-nums">{format.number(row.gpa, GPA)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
