import { Download } from "lucide-react";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";

import { Avatar } from "@/components/avatar";
import { DataTable, type Column } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import type { ClassSummary } from "@/features/learning/queries";
import { hasEnoughSessions, percent } from "@/lib/academic/analytics";
import { GRADE_SCALE, isPassed } from "@/lib/academic/grades";

import { AttendanceChart } from "./attendance-chart";
import { RangeBar, ShareBar } from "./bars";
import { MessageDialog } from "./message-dialog";
import { getAnalytics, type Analytics, type StudentRow } from "./queries";
import { getReasonText } from "./reasons";

type Props = { role: "lecturer" | "admin"; found: ClassSummary };

/** Who needs help, and what was hard. Students and parents never reach this. */
export async function AnalyticsTab({ role, found }: Props) {
  const analytics = await getAnalytics(found.id);
  if (!analytics) notFound();
  const t = await getTranslations("analytics");
  if (!hasEnoughSessions(analytics.sessions.length)) return <p className="text-muted-foreground">{t("empty")}</p>;
  const attention = analytics.students.filter(({ reasons }) => reasons.length > 0);

  return (
    <div className="flex flex-col gap-10">
      <Section title={t("summary")}>
        <Summary totals={analytics.totals} attention={attention.length} />
      </Section>
      <Section title={t("needs")} hint={t("needsHint")}>
        <Attention rows={attention} classId={role === "lecturer" ? found.id : null} />
      </Section>
      <Section title={t("bySession")}>
        <AttendanceChart planned={found.sessions} sessions={analytics.sessions} />
      </Section>
      <Section title={t("scores")}>
        <Scores analytics={analytics} />
      </Section>
      <Section title={t("distribution")}>
        <Distribution students={analytics.students} />
      </Section>
      <Section title={t("materials")} hint={t("materialsHint")}>
        <Materials analytics={analytics} />
      </Section>
      <Section title={t("compare")}>
        <Compare section={found.section} analytics={analytics} />
      </Section>
      <Section title={t("table")}>
        <Button asChild variant="outline" className="self-start">
          <a href={`/api/classes/${found.id}/analytics`} download>
            <Download aria-hidden />
            {t("csv")}
          </a>
        </Button>
        <Students rows={analytics.students} />
      </Section>
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <h2 className="text-lg font-bold">{title}</h2>
      {hint ? <p className="max-w-[70ch] text-muted-foreground">{hint}</p> : null}
      {children}
    </section>
  );
}

/** Whole percents and scores in the visitor's language, with words where there is nothing yet. */
async function getNumbers() {
  const t = await getTranslations("analytics");
  const format = await getFormatter();
  return {
    share: (part: number, whole: number) => {
      const value = percent(part, whole);
      return value === null ? t("none") : t("percent", { value });
    },
    score: (value: number | null) => (value === null ? t("none") : format.number(value)),
  };
}

async function Summary({ totals, attention }: { totals: Analytics["totals"]; attention: number }) {
  const t = await getTranslations("analytics");
  const { share, score } = await getNumbers();
  const facts = [
    ["attention", attention],
    ["attendance", share(totals.attended, totals.expected)],
    ["score", score(totals.averageScore)],
    ["onTime", share(totals.onTime, totals.toHandIn)],
  ] as const;
  return (
    <dl className="grid gap-x-8 rounded-md border bg-surface px-4 md:grid-cols-2">
      {facts.map(([key, value]) => (
        <div key={key} className="flex min-h-11 items-center justify-between gap-4">
          <dt>{t(key)}</dt>
          <dd className="font-bold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

async function Attention({ rows, classId }: { rows: StudentRow[]; classId: string | null }) {
  const t = await getTranslations("analytics");
  const reasonText = await getReasonText();
  if (rows.length === 0) return <p>{t("needsEmpty")}</p>;
  return (
    <ul className="divide-y rounded-md border bg-surface">
      {rows.map((row) => (
        <li key={row.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 gap-3">
            <Avatar name={row.name} />
            <div className="min-w-0">
              <h3 className="font-medium">{row.name}</h3>
              <ul className="flex flex-wrap gap-x-6 text-sm text-absent">
                {row.reasons.map((reason) => (
                  <li key={reason.code}>{reasonText(reason)}</li>
                ))}
              </ul>
            </div>
          </div>
          {classId ? <MessageDialog classId={classId} studentId={row.id} name={row.name} /> : null}
        </li>
      ))}
    </ul>
  );
}

async function Scores({ analytics }: { analytics: Analytics }) {
  const t = await getTranslations("analytics");
  const strip = await getTranslations("sessionStrip.exam");
  const { score } = await getNumbers();
  const { uts, uas } = analytics.exams;
  const rows = [...analytics.assignments, { ...uts, title: strip("uts") }, { ...uas, title: strip("uas") }].flatMap(
    ({ title, average, lowest, highest }) =>
      average === null || lowest === null || highest === null ? [] : [{ title, average, lowest, highest }],
  );
  if (rows.length === 0) return <p className="text-muted-foreground">{t("scoresEmpty")}</p>;
  const hardest = rows.reduce((a, b) => (b.average < a.average ? b : a));
  return (
    <>
      {rows.length > 1 ? <p>{t("scoresSummary", { title: hardest.title, average: score(hardest.average) })}</p> : null}
      <DataTable
        label={t("scores")}
        rows={rows.map((row, index) => ({ ...row, id: String(index) }))}
        rowKey={({ id }) => id}
        columns={[
          { key: "work", label: t("work"), isTitle: true, cell: ({ title }) => title },
          {
            key: "range",
            label: `${t("lowest")} – ${t("highest")}`,
            cell: (row) => (
              <span className="flex flex-col gap-1 max-md:items-end">
                <RangeBar {...row} />
                <span className="text-sm text-muted-foreground tabular-nums">
                  {t("range", { lowest: score(row.lowest), highest: score(row.highest) })}
                </span>
              </span>
            ),
          },
          {
            key: "average",
            label: t("average"),
            isNumber: true,
            cell: ({ average }) => <span className="font-bold">{score(average)}</span>,
          },
        ]}
      />
    </>
  );
}

async function Distribution({ students }: { students: StudentRow[] }) {
  const t = await getTranslations("analytics");
  const graded = students.filter(({ letter }) => letter !== null);
  if (graded.length === 0) return <p className="text-muted-foreground">{t("distributionEmpty")}</p>;
  const rows = GRADE_SCALE.map(({ letter, points }) => ({
    letter,
    points,
    count: graded.filter((student) => student.letter === letter).length,
  }));
  const most = rows.reduce((a, b) => (b.count > a.count ? b : a));
  const passed = rows.filter(({ points }) => isPassed(points)).reduce((sum, { count }) => sum + count, 0);
  return (
    <>
      <p>{t("distributionSummary", { passed, total: graded.length, letter: most.letter })}</p>
      <DataTable
        label={t("distribution")}
        rows={rows}
        rowKey={({ letter }) => letter}
        columns={[
          { key: "letter", label: t("final"), isTitle: true, cell: ({ letter }) => letter },
          {
            key: "count",
            label: t("students"),
            cell: ({ count }) => (
              <span className="flex items-center gap-4 max-md:justify-end">
                {/* The longest bar is the most common grade. */}
                <ShareBar share={count / most.count} />
                <span className="w-8 text-right tabular-nums">{count}</span>
              </span>
            ),
          },
        ]}
      />
    </>
  );
}

async function Materials({ analytics }: { analytics: Analytics }) {
  const t = await getTranslations("analytics");
  const { materials, totals } = analytics;
  if (materials.length === 0 || totals.students === 0) {
    return <p className="text-muted-foreground">{t("materialsEmpty")}</p>;
  }
  const least = materials.reduce((a, b) => (b.opened < a.opened ? b : a));
  return (
    <>
      <p>{t("materialsSummary", { title: least.title, opened: least.opened, total: totals.students })}</p>
      <DataTable
        label={t("materials")}
        rows={materials.map((row, index) => ({ ...row, id: String(index) }))}
        rowKey={({ id }) => id}
        columns={[
          { key: "material", label: t("material"), isTitle: true, cell: ({ title }) => title },
          { key: "session", label: t("session"), isNumber: true, isExtra: true, cell: ({ number }) => number },
          {
            key: "opened",
            label: t("opened"),
            cell: ({ opened }) => (
              <span className="flex flex-col gap-1 max-md:items-end">
                <ShareBar share={opened / totals.students} />
                <span className="text-sm tabular-nums">{t("openedCount", { opened, total: totals.students })}</span>
              </span>
            ),
          },
        ]}
      />
    </>
  );
}

async function Compare({ section, analytics }: { section: string; analytics: Analytics }) {
  const t = await getTranslations("analytics");
  const { share, score } = await getNumbers();
  if (analytics.sections.length === 0) return <p className="text-muted-foreground">{t("compareEmpty")}</p>;
  const rows = [
    { section, label: t("thisClass", { section }), totals: analytics.totals },
    ...analytics.sections.map((other) => ({ ...other, label: other.section })),
  ];
  return (
    <DataTable
      label={t("compare")}
      rows={rows}
      rowKey={(row) => row.section}
      columns={[
        { key: "section", label: t("section"), isTitle: true, cell: ({ label }) => label },
        { key: "students", label: t("students"), isNumber: true, cell: ({ totals }) => totals.students },
        {
          key: "attendance",
          label: t("attendance"),
          isNumber: true,
          cell: ({ totals }) => share(totals.attended, totals.expected),
        },
        { key: "score", label: t("score"), isNumber: true, cell: ({ totals }) => score(totals.averageScore) },
        {
          key: "onTime",
          label: t("onTime"),
          isNumber: true,
          cell: ({ totals }) => share(totals.onTime, totals.toHandIn),
        },
      ]}
    />
  );
}

async function Students({ rows }: { rows: StudentRow[] }) {
  const t = await getTranslations("analytics");
  const { share, score } = await getNumbers();
  const columns: Column<StudentRow>[] = [
    { key: "name", label: t("name"), isTitle: true, cell: ({ name }) => name },
    { key: "nim", label: t("nim"), isNumber: true, isExtra: true, cell: ({ nim }) => nim },
    {
      key: "attendance",
      label: t("attendance"),
      isNumber: true,
      cell: ({ attended, expected }) => share(attended, expected),
    },
    { key: "absences", label: t("absences"), isNumber: true, cell: ({ absences }) => absences },
    { key: "missing", label: t("missing"), isNumber: true, cell: ({ missing }) => missing },
    { key: "average", label: t("average2"), isNumber: true, cell: ({ averageScore }) => score(averageScore) },
    ...(rows.some(({ letter }) => letter !== null)
      ? [{ key: "final", label: t("final"), isNumber: true, cell: ({ letter }: StudentRow) => letter }]
      : []),
  ];
  return <DataTable label={t("table")} rows={rows} rowKey={({ id }) => id} columns={columns} />;
}
