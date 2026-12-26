import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { getSeats } from "@/features/exams/queries";
import { JournalSection } from "@/features/journal/journal-section";
import { BackLink, classPath, type ClassRole } from "@/features/learning/class-frame";
import { getClass, getClassPeople } from "@/features/learning/queries";
import { getSession } from "@/features/schedule/queries";
import { FULL_DATE, TIME } from "@/i18n/formats";
import { localized } from "@/i18n/localized";

import { AttendancePanel } from "./attendance-panel";
import { getMarks, getWindow } from "./queries";

type Props = { role: Exclude<ClassRole, "student">; profileId: string; classId: string; sessionId: string };

/** Attendance of one session. An assistant opens it and shows the code, and the lecturer does everything else. */
export async function AttendancePage({ role, profileId, classId, sessionId }: Props) {
  const [found, entry] = await Promise.all([getClass(classId, role, profileId), getSession(sessionId)]);
  if (!found || !entry || entry.classId !== classId) notFound();
  const t = await getTranslations("attendance");
  const learning = await getTranslations("learning");
  const schedule = await getTranslations("schedule");
  const locale = await getLocale();
  const format = await getFormatter();
  const [people, marks, window, seats] = await Promise.all([
    getClassPeople(classId),
    getMarks(sessionId),
    getWindow(sessionId),
    entry.type === "lecture" || role === "assistant" ? null : getSeats(sessionId),
  ]);
  const title = localized(entry.course, locale);
  const subtitle = schedule("classLine", {
    section: entry.section,
    session:
      entry.type === "lecture" ? schedule("sessionNumber", { number: entry.number }) : schedule(`type.${entry.type}`),
  });

  return (
    <div className="flex flex-col gap-6">
      <BackLink href={`${classPath(role, classId)}?tab=attendance`}>{learning("backToClass")}</BackLink>
      <div>
        <p className="text-muted-foreground">{t("title")}</p>
        <h1 className="text-xl font-bold">{title}</h1>
        <p className="text-muted-foreground tabular-nums">
          {subtitle}
          <span className="block">
            {format.dateTime(new Date(entry.startsAt), { weekday: "long", ...FULL_DATE, ...TIME })}
          </span>
        </p>
      </div>
      <AttendancePanel
        role={role}
        session={{ id: entry.id, startsAt: entry.startsAt, endsAt: entry.endsAt, isCancelled: entry.isCancelled }}
        title={title}
        subtitle={subtitle}
        people={people.map(({ id, name, nim }) => ({ id, name, nim }))}
        marks={marks}
        window={window}
        seats={seats}
        now={new Date().toISOString()}
      >
        {role === "assistant" ? null : <JournalSection role={role} session={entry} marks={marks} />}
      </AttendancePanel>
    </div>
  );
}
