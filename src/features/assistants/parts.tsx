import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { Person } from "@/components/avatar";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { MeetingTime } from "@/features/krs/meeting-time";
import { FULL_DATE, GPA } from "@/i18n/formats";
import { localized } from "@/i18n/localized";
import { lastDayToPay } from "@/lib/academic/bills";
import { atJakarta, jakartaDate } from "@/lib/academic/dates";
import type { Role } from "@/lib/auth/roles";

import {
  ConfirmHoursDialog,
  DecideDialogs,
  DeleteHoursDialog,
  EndDialog,
  HoursDialog,
  ReturnHoursDialog,
  type VacancyFields,
} from "./dialogs";
import { canDecide, getHours, getPositions, type HoursEntry, type Opening, type Position, type Post } from "./queries";

/** "Pemrograman Web, kelas A", or the name of the unit. */
export async function createPostName(): Promise<(post: Post) => string> {
  const t = await getTranslations("assistants");
  const locale = await getLocale();
  return (post) =>
    post.classId === null
      ? post.unit
      : t("className", { course: localized(post.course, locale), section: post.section });
}

export const toFields = ({ id, post, location, shifts, description, places, closesAt }: Opening): VacancyFields => ({
  id,
  unit: post.classId === null ? post.unit : "",
  location: location ?? "",
  shifts: shifts ?? "",
  description,
  places,
  closesOn: jakartaDate(lastDayToPay(closesAt)),
});

/** One vacancy: what it is, when, and until when. The buttons come from the page. */
export async function OpeningItem({ opening, children }: { opening: Opening; children?: React.ReactNode }) {
  const t = await getTranslations("assistants");
  const name = (await createPostName())(opening.post);
  const format = await getFormatter();
  const { post, lecturer, location, shifts, description, places, taken, closesAt, meetings } = opening;
  const facts = [
    ...(post.classId === null
      ? ([
          ["location", location],
          ["shifts", shifts],
        ] as const)
      : ([
          ["lecturer", lecturer],
          ["meetings", <MeetingTime key="time" meetings={meetings} />],
        ] as const)),
    ["places", t("facts.placesLeft", { left: Math.max(0, places - taken), places })],
    ["closes", format.dateTime(lastDayToPay(closesAt), FULL_DATE)],
  ] as const;
  return (
    <li className="flex flex-col gap-4 p-4 md:p-6">
      <div className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">{t(post.classId === null ? "kinds.unit" : "kinds.class")}</p>
        <h3 className="font-bold [overflow-wrap:anywhere]">{name}</h3>
        <p className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line">{description}</p>
      </div>
      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
        {facts.map(([key, value]) => (
          <div key={key} className="min-w-0">
            <dt className="text-sm text-muted-foreground">{t(`facts.${key}`)}</dt>
            <dd className="font-medium [overflow-wrap:anywhere] whitespace-pre-line tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {children}
    </li>
  );
}

export const ItemList = ({ children }: { children: React.ReactNode }) => (
  <ul className="divide-y rounded-md border bg-surface">{children}</ul>
);

/** When something was sent or decided, and the semester it is for. */
async function PositionDates({ position }: { position: Position }) {
  const t = await getTranslations("assistants");
  const semester = await getTranslations("semester");
  const format = await getFormatter();
  const { decidedAt, sentAt, year, term } = position;
  return (
    <p className="text-sm text-muted-foreground tabular-nums">
      {semester("name", { term: semester(`terms.${term}`), year })}
      <span className="block">
        {t(decidedAt ? "decidedOn" : "sentOn", { date: format.dateTime(new Date(decidedAt ?? sentAt), FULL_DATE) })}
      </span>
    </p>
  );
}

/** For the lecturer and the admin: one student, with what matters for the decision. */
export async function ApplicantItem({ role, position }: { role: Role; position: Position }) {
  const t = await getTranslations("assistants");
  const locale = await getLocale();
  const format = await getFormatter();
  const name = (await createPostName())(position.post);
  const { id, student, nim, program, reason, state, note, gpa, letter, post, confirmedHours } = position;
  return (
    <li className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Person name={student} detail={`${nim}, ${localized(program, locale)}`} />
        <StatusBadge status={`assistant.${state}`} />
      </div>
      <div>
        <p className="font-medium [overflow-wrap:anywhere]">{name}</p>
        <PositionDates position={position} />
      </div>
      {gpa === null ? null : (
        <p className="tabular-nums">
          {post.classId === null
            ? t("decide.gpa", { gpa: format.number(gpa, GPA) })
            : t("decide.results", { gpa: format.number(gpa, GPA), letter: letter ?? "-" })}
        </p>
      )}
      <p className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line">{reason}</p>
      {note ? (
        <p className="max-w-[70ch] [overflow-wrap:anywhere] text-muted-foreground">{t("noteLine", { note })}</p>
      ) : null}
      {state === "running" || state === "finished" ? (
        <p className="tabular-nums">{t("hours.total", { hours: confirmedHours })}</p>
      ) : null}
      <div className="flex flex-wrap gap-2 empty:hidden">
        {canDecide(role, position) ? (
          <DecideDialogs id={id} student={student} isChoice={role === "lecturer"} />
        ) : state === "running" ? (
          <EndDialog id={id} student={student} />
        ) : null}
      </div>
    </li>
  );
}

type HoursProps = { role: Role; position: Position; entries: readonly HoursEntry[] };

/** The days of one position. The student writes them, and the lecturer or the admin confirms them. */
export async function HoursSection({ role, position, entries }: HoursProps) {
  const t = await getTranslations("assistants.hours");
  const format = await getFormatter();
  const name = (await createPostName())(position.post);
  const { id, student, state, decidedAt, endsOn, canManage, confirmedHours } = position;
  const today = jakartaDate(new Date());
  const until = today < endsOn ? today : endsOn;
  const from = decidedAt ? jakartaDate(new Date(decidedAt)) : until;
  const isOwn = role === "student";
  const canWrite = isOwn && position.status === "approved" && state === "running" && from <= until;
  const waiting = entries.filter(({ status }) => status === "pending").map((entry) => entry.id);
  const dateOf = (day: string) => format.dateTime(atJakarta(day, "12:00"), FULL_DATE);
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <h2 className="text-lg font-bold [overflow-wrap:anywhere]">{isOwn ? name : student}</h2>
          {isOwn ? null : <p className="text-muted-foreground">{name}</p>}
          <p className="tabular-nums">{t("total", { hours: confirmedHours })}</p>
        </div>
        {canWrite ? (
          <div>
            <HoursDialog applicationId={id} from={from} until={until} />
          </div>
        ) : canManage && waiting.length > 1 ? (
          <div>
            <ConfirmHoursDialog
              applicationId={id}
              entryIds={waiting}
              label={t("confirmAll", { count: waiting.length })}
              name={t("confirmAllOf", { count: waiting.length, student })}
            />
          </div>
        ) : null}
      </div>
      {entries.length === 0 ? (
        <p className="max-w-[70ch] text-muted-foreground">{t(isOwn ? "emptyOwn" : "empty")}</p>
      ) : (
        <ItemList>
          {entries.map((entry) => {
            const date = dateOf(entry.workedOn);
            return (
              <li key={entry.id} className="flex flex-col gap-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h3 className="font-medium tabular-nums">{t("line", { date, hours: entry.hours })}</h3>
                  <StatusBadge status={`guidance.${entry.status}`} />
                </div>
                <p className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line">{entry.activity}</p>
                {entry.feedback ? (
                  <p className="max-w-[70ch] text-sm [overflow-wrap:anywhere] text-muted-foreground">
                    {t("feedback", { note: entry.feedback })}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2 empty:hidden">
                  {canWrite && entry.status !== "confirmed" ? (
                    <>
                      <HoursDialog applicationId={id} from={from} until={until} entry={entry} date={date} />
                      <DeleteHoursDialog entryId={entry.id} date={date} />
                    </>
                  ) : null}
                  {canManage && entry.status === "pending" ? (
                    <>
                      <ConfirmHoursDialog
                        applicationId={id}
                        entryIds={[entry.id]}
                        label={t("confirm")}
                        name={t("confirmOne", { date })}
                      />
                      <ReturnHoursDialog applicationId={id} entryId={entry.id} date={date} />
                    </>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ItemList>
      )}
    </section>
  );
}

/** For the lecturer and the admin: everyone whose hours they confirm, those with waiting days first. */
export async function HoursList({ role }: { role: Role }) {
  const t = await getTranslations("assistants.hours");
  const [positions, entries] = await Promise.all([getPositions(), getHours()]);
  const shown = positions
    .filter(({ canManage, state, pendingEntries }) => canManage && (state === "running" || pendingEntries > 0))
    .toSorted((a, b) => b.pendingEntries - a.pendingEntries);
  if (shown.length === 0) return <p className="max-w-[70ch] text-muted-foreground">{t("nobody")}</p>;
  return (
    <div className="flex flex-col gap-8">
      {shown.map((position) => (
        <HoursSection
          key={position.id}
          role={role}
          position={position}
          entries={entries.filter(({ applicationId }) => applicationId === position.id)}
        />
      ))}
    </div>
  );
}

/** The own applications of a student, the newest first. */
export async function OwnApplication({ position, children }: { position: Position; children?: React.ReactNode }) {
  const t = await getTranslations("assistants");
  const name = (await createPostName())(position.post);
  const { post, state, note, reason, id, confirmedHours } = position;
  return (
    <li className="flex flex-col gap-3 p-4 md:p-6">
      <div>
        <p className="text-sm text-muted-foreground">{t(post.classId === null ? "kinds.unit" : "kinds.class")}</p>
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="font-bold [overflow-wrap:anywhere]">{name}</h3>
          <StatusBadge status={`assistant.${state}`} />
        </div>
        <PositionDates position={position} />
      </div>
      <p className="max-w-[70ch]">
        {state === "submitted"
          ? t(post.classId === null ? "states.submittedUnit" : "states.submitted")
          : t(`states.${state}`, { hours: confirmedHours })}
      </p>
      {note ? <p className="max-w-[70ch] [overflow-wrap:anywhere]">{t("noteLine", { note })}</p> : null}
      <p className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line text-muted-foreground">
        {t("yourReason", { reason })}
      </p>
      <div className="flex flex-wrap gap-2 empty:hidden">
        {state === "finished" ? (
          <Button asChild variant="outline">
            <a href={`/api/assistants/certificates/${id}`} target="_blank" rel="noopener noreferrer">
              {t("certificate.download")}
            </a>
          </Button>
        ) : null}
        {children}
      </div>
    </li>
  );
}
