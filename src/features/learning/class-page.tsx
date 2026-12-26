import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";

import { Person } from "@/components/avatar";
import { DataTable } from "@/components/data-table";
import { AnalyticsTab } from "@/features/analytics/analytics-tab";
import { AttendanceTab } from "@/features/attendance/attendance-tab";
import { getSessionStates } from "@/features/attendance/queries";
import { DiscussionTab } from "@/features/discussions/discussion-tab";
import { GradesTab } from "@/features/grades/grades-tab";
import { SyllabusTab } from "@/features/syllabus/syllabus-tab";
import { SessionStrip } from "@/components/session-strip";
import { TabLinks } from "@/components/tab-links";
import { localized } from "@/i18n/localized";

import { AnnouncementDialog } from "./announcement-dialog";
import { AnnouncementList } from "./announcement-list";
import { AssignmentsTab } from "./assignments-tab";
import { BackLink, classPath, type ClassRole } from "./class-frame";
import { MaterialsTab } from "./materials-tab";
import { getAnnouncements, getClass, getClassPeople, toCells } from "./queries";

const TABS = [
  "materials",
  "syllabus",
  "assignments",
  "discussion",
  "attendance",
  "grades",
  "analytics",
  "announcements",
  "people",
] as const;

type Props = {
  role: ClassRole;
  profileId: string;
  classId: string;
  tab: string | string[] | undefined;
};

/** Everything about one class. The lecturer manages it, students and admins read it. */
export async function ClassPage({ role, profileId, classId, tab: wanted }: Props) {
  const found = await getClass(classId, role, profileId);
  if (!found) notFound();
  const t = await getTranslations("learning");
  const locale = await getLocale();
  const hasSessions = found.kind === "regular";
  const isAssistant = role === "assistant";
  // Students never see analytics, and a thesis or internship has no sessions to look at or to plan.
  // The discussion is only for the people in the class, not for admins.
  const isHidden: Partial<Record<(typeof TABS)[number], boolean>> = {
    syllabus: !hasSessions,
    analytics: !hasSessions || role === "student" || isAssistant,
    discussion: role === "admin",
    // Never the final grades, and the rest is not part of the duty.
    grades: isAssistant,
    announcements: isAssistant,
  };
  const tabs = TABS.filter((value) => !isHidden[value]);
  const tab = tabs.find((value) => value === wanted) ?? "materials";
  const path = classPath(role, classId);
  const states = await getSessionStates(role, classId);

  return (
    <div className="flex flex-col gap-6">
      <BackLink
        href={isAssistant ? "/student/assistants" : role === "admin" ? `/admin/classes/${classId}` : `/${role}/classes`}
      >
        {t(isAssistant ? "backToAssistants" : role === "admin" ? "backToClass" : "back")}
      </BackLink>
      <div>
        <h1 className="text-xl font-bold">{localized(found.name, locale)}</h1>
        <p className="text-muted-foreground">
          {t("classLine", { code: found.code, section: found.section })}
          {role === "lecturer" ? null : <span className="block">{found.lecturerName}</span>}
        </p>
        {isAssistant ? <p className="max-w-[70ch] pt-2">{t("assistantNote")}</p> : null}
      </div>
      {hasSessions ? (
        <SessionStrip size="large" cells={toCells(found.sessions, states, new Date())} />
      ) : (
        <p className="text-muted-foreground">{t(found.kind === "thesis" ? "thesisClass" : "internshipClass")}</p>
      )}
      <TabLinks
        label={t("tabs.label")}
        current={tab}
        options={tabs.map((value) => ({ value, label: t(`tabs.${value}`), href: `${path}?tab=${value}` }))}
      />
      {tab === "materials" ? <MaterialsTab role={role} found={found} /> : null}
      {tab === "syllabus" ? <SyllabusTab role={isAssistant ? "student" : role} classId={found.id} /> : null}
      {tab === "assignments" ? <AssignmentsTab role={role} found={found} /> : null}
      {tab === "discussion" && role !== "admin" ? <DiscussionTab role={role} classId={found.id} /> : null}
      {tab === "attendance" ? <AttendanceTab role={role} found={found} /> : null}
      {tab === "grades" && !isAssistant ? <GradesTab role={role} found={found} /> : null}
      {tab === "analytics" && role !== "student" && !isAssistant ? <AnalyticsTab role={role} found={found} /> : null}
      {tab === "announcements" ? <AnnouncementsTab role={role} classId={classId} /> : null}
      {tab === "people" ? <PeopleTab classId={classId} showNim={role === "lecturer" || role === "admin"} /> : null}
    </div>
  );
}

async function AnnouncementsTab({ role, classId }: { role: ClassRole; classId: string }) {
  const t = await getTranslations("learning.announcements");
  const items = await getAnnouncements({ classId });
  return (
    <div className="flex flex-col gap-4">
      {role === "lecturer" ? <AnnouncementDialog classId={classId} /> : null}
      {items.length > 0 ? (
        <AnnouncementList items={items} canDelete={role !== "student"} />
      ) : (
        <p className="text-muted-foreground">{t("empty")}</p>
      )}
    </div>
  );
}

/** Everyone sees names and study programs. Only the lecturer and admins see the NIM. */
async function PeopleTab({ classId, showNim }: { classId: string; showNim: boolean }) {
  const t = await getTranslations("learning");
  const locale = await getLocale();
  const people = await getClassPeople(classId);
  if (people.length === 0) return <p className="text-muted-foreground">{t("people.empty")}</p>;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-muted-foreground">{t("people.count", { count: people.length })}</p>
      <DataTable
        label={t("tabs.people")}
        rows={people}
        rowKey={(row) => row.id}
        columns={[
          { key: "name", label: t("people.name"), isTitle: true, cell: (row) => <Person name={row.name} /> },
          ...(showNim
            ? [
                {
                  key: "nim",
                  label: t("people.nim"),
                  cell: (row: (typeof people)[number]) => (
                    <span className="whitespace-nowrap tabular-nums">{row.nim}</span>
                  ),
                },
              ]
            : []),
          { key: "program", label: t("people.program"), cell: (row) => localized(row.program, locale) },
        ]}
      />
    </div>
  );
}
