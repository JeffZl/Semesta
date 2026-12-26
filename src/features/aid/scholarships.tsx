import { getFormatter, getTranslations } from "next-intl/server";

import { Person } from "@/components/avatar";
import { DataTable } from "@/components/data-table";
import { StatusBadge } from "@/components/status-badge";
import { getRecord } from "@/features/records/queries";
import { FULL_DATE, GPA } from "@/i18n/formats";
import { scholarshipBlock } from "@/lib/academic/aid";
import { lastDayToPay } from "@/lib/academic/bills";
import { jakartaDate } from "@/lib/academic/dates";
import { cumulativeGpa } from "@/lib/academic/grades";

import {
  ApplyDialog,
  DeleteScholarshipDialog,
  EndScholarshipDialog,
  ReviewApplicationDialogs,
  ScholarshipDialog,
  WithdrawApplicationDialog,
} from "./dialogs";
import {
  getApplications,
  getOwnApplications,
  getPrograms,
  isActiveStudent,
  type OwnApplication,
  type Program,
} from "./queries";
import { AdminPaymentTabs, StudentPaymentTabs } from "./tabs";

/** The conditions of a scholarship in one line each. */
async function ProgramFacts({ program }: { program: Program }) {
  const t = await getTranslations("aid.facts");
  const format = await getFormatter();
  const facts = [
    ["discount", t("percent", { percent: program.percent })],
    ["minimumGpa", format.number(program.minimumGpa, GPA)],
    ["places", t("taken", { taken: program.taken, quota: program.quota })],
    ["closes", format.dateTime(lastDayToPay(program.closesAt), FULL_DATE)],
  ] as const;
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 md:grid-cols-4">
      {facts.map(([key, value]) => (
        <div key={key} className="min-w-0">
          <dt className="text-sm text-muted-foreground">{t(key)}</dt>
          <dd className="font-medium tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Beasiswa for a student: their own first, then what is open. */
export async function StudentScholarships({ studentId }: { studentId: string }) {
  const t = await getTranslations("aid");
  const errors = await getTranslations("errors.aid");
  const nav = await getTranslations("nav.items");
  const format = await getFormatter();
  const [programs, applications, record, isActive] = await Promise.all([
    getPrograms(),
    getOwnApplications(studentId),
    getRecord(studentId),
    isActiveStudent(studentId),
  ]);
  const gpa = cumulativeGpa(record?.results ?? []);
  const now = new Date();
  const hasOne = applications.some(({ status }) => status === "submitted" || status === "approved");
  const open = programs.filter(({ closesAt }) => Date.parse(closesAt) > now.getTime());

  return (
    <div className="flex max-w-220 flex-col gap-8">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-bold">{nav("payments.label")}</h1>
          <p className="max-w-[70ch] text-muted-foreground">{t("intro")}</p>
        </div>
        <StudentPaymentTabs current="scholarships" />
      </div>
      {applications.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold">{t("own")}</h2>
          <ul className="divide-y rounded-md border bg-surface">
            {applications.map((application) => (
              <OwnRow key={application.id} application={application} />
            ))}
          </ul>
        </section>
      ) : null}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{t("open")}</h2>
        <p>{gpa === null ? t("noGpa") : t("yourGpa", { gpa: format.number(gpa, GPA) })}</p>
        {/* These hold for every scholarship, so they are said once. */}
        {!isActive ? <p>{t("inactive")}</p> : hasOne ? <p>{errors("already_applied")}</p> : null}
        {open.length === 0 ? (
          <p className="text-muted-foreground">{t("none")}</p>
        ) : (
          <ul className="divide-y rounded-md border bg-surface">
            {open.map((program) => {
              const block = scholarshipBlock(program, { gpa, hasOne }, now);
              return (
                <li key={program.id} className="flex flex-col gap-4 p-4 md:p-6">
                  <div className="flex flex-col gap-1">
                    <h3 className="font-bold [overflow-wrap:anywhere]">{program.title}</h3>
                    {program.description ? (
                      <p className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line text-muted-foreground">
                        {program.description}
                      </p>
                    ) : null}
                  </div>
                  <ProgramFacts program={program} />
                  {!isActive || block === "already_applied" ? null : block ? (
                    <p className="max-w-[70ch]">{errors(block)}</p>
                  ) : (
                    <div>
                      <ApplyDialog id={program.id} title={program.title} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

async function OwnRow({ application }: { application: OwnApplication }) {
  const t = await getTranslations("aid");
  const format = await getFormatter();
  const { id, title, status, note, sentAt, decidedAt, percent } = application;
  return (
    <li className="flex flex-col gap-3 p-4 md:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="font-bold [overflow-wrap:anywhere]">{title}</h3>
        <StatusBadge status={`aid.${status}`} />
      </div>
      <p className="max-w-[70ch]">{t(`states.${status}`, { percent })}</p>
      <p className="text-sm text-muted-foreground tabular-nums">
        {decidedAt
          ? t("decidedOn", { date: format.dateTime(new Date(decidedAt), FULL_DATE) })
          : t("sentOn", { date: format.dateTime(new Date(sentAt), FULL_DATE) })}
      </p>
      {note ? <p className="max-w-[70ch] [overflow-wrap:anywhere]">{t("noteLine", { note })}</p> : null}
      {status === "submitted" ? (
        <div>
          <WithdrawApplicationDialog id={id} title={title} />
        </div>
      ) : null}
    </li>
  );
}

/** Beasiswa for admins: what waits, the programs, and who has one now. */
export async function AdminScholarships() {
  const t = await getTranslations("aid");
  const nav = await getTranslations("nav.items");
  const format = await getFormatter();
  const [programs, applications] = await Promise.all([getPrograms(), getApplications()]);
  const programOf = new Map(programs.map((program) => [program.id, program]));
  const waiting = applications.filter(({ status }) => status === "submitted");
  const running = applications.filter(({ status }) => status === "approved");
  const used = new Set(applications.map(({ programId }) => programId));

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <h1 className="text-xl font-bold">{nav("payments.label")}</h1>
          <ScholarshipDialog />
        </div>
        <AdminPaymentTabs current="scholarships" />
      </div>

      <section className="flex max-w-220 flex-col gap-3">
        <h2 className="text-lg font-bold">{t("review.waiting")}</h2>
        {waiting.length === 0 ? (
          <p className="text-muted-foreground">{t("review.nothing")}</p>
        ) : (
          <ul className="divide-y rounded-md border bg-surface">
            {waiting.map((application) => {
              const program = programOf.get(application.programId);
              if (!program) return null;
              return (
                <li key={application.id} className="flex flex-col gap-3 p-4 md:p-6">
                  <Person name={application.name}>
                    {application.name}
                    <span className="block text-sm font-normal text-muted-foreground tabular-nums">
                      {application.nim}
                    </span>
                  </Person>
                  <p className="font-medium">{program.title}</p>
                  <p className="text-sm text-muted-foreground tabular-nums">
                    {t("review.line", {
                      gpa: format.number(application.gpa ?? 0, GPA),
                      minimum: format.number(program.minimumGpa, GPA),
                      taken: program.taken,
                      quota: program.quota,
                    })}
                  </p>
                  <p className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line">{application.reason}</p>
                  <div className="flex flex-wrap gap-2">
                    <ReviewApplicationDialogs id={application.id} name={application.name} percent={program.percent} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{t("programs")}</h2>
        {programs.length === 0 ? (
          <p className="text-muted-foreground">{t("noPrograms")}</p>
        ) : (
          <ul className="divide-y rounded-md border bg-surface">
            {programs.map((program) => (
              <li key={program.id} className="flex flex-col gap-4 p-4 md:p-6">
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div className="min-w-0">
                    <h3 className="font-bold [overflow-wrap:anywhere]">{program.title}</h3>
                    {program.description ? (
                      <p className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line text-muted-foreground">
                        {program.description}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <ScholarshipDialog
                      // A saved change starts the form again with the new values.
                      key={JSON.stringify(program)}
                      scholarship={{
                        id: program.id,
                        title: program.title,
                        description: program.description,
                        percent: program.percent,
                        quota: program.quota,
                        minimumGpa: program.minimumGpa.toFixed(2),
                        closesOn: jakartaDate(lastDayToPay(program.closesAt)),
                      }}
                    />
                    {used.has(program.id) ? null : <DeleteScholarshipDialog id={program.id} title={program.title} />}
                  </div>
                </div>
                <ProgramFacts program={program} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{t("recipients")}</h2>
        {running.length === 0 ? (
          <p className="text-muted-foreground">{t("noRecipients")}</p>
        ) : (
          <DataTable
            label={t("recipients")}
            rows={running}
            rowKey={({ id }) => id}
            columns={[
              {
                key: "student",
                label: t("columns.student"),
                isTitle: true,
                cell: ({ name, nim }) => (
                  <Person name={name}>
                    {name}
                    <span className="block text-sm font-normal text-muted-foreground tabular-nums">{nim}</span>
                  </Person>
                ),
              },
              {
                key: "program",
                label: t("columns.program"),
                cell: ({ programId }) => programOf.get(programId)?.title,
              },
              {
                key: "since",
                label: t("columns.since"),
                isExtra: true,
                cell: ({ decidedAt }) => (decidedAt ? format.dateTime(new Date(decidedAt), FULL_DATE) : null),
              },
              {
                key: "action",
                label: t("columns.action"),
                isAction: true,
                cell: ({ id, name }) => <EndScholarshipDialog id={id} name={name} />,
              },
            ]}
          />
        )}
      </section>
    </div>
  );
}
