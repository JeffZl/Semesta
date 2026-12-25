import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/status-badge";
import { localized } from "@/i18n/localized";
import { isPastDue, isTaskDueSoon, submissionState } from "@/lib/academic/assignments";
import { addDays, atJakarta, jakartaDate } from "@/lib/academic/dates";

import { GroupNote } from "@/features/groups/group-note";

import { AnnouncementList } from "./announcement-list";
import { DueLine } from "./due-line";
import { countWaiting, getAnnouncements, getAssignments, getMyClasses, timingOf } from "./queries";

const RECENT_DAYS = 14;
const MOST_ANNOUNCEMENTS = 3;

/** Tasks due within a week for students, and work that waits for a score for lecturers. */
export async function HomeTasks({ role, profileId }: { role: "student" | "lecturer"; profileId: string }) {
  const t = await getTranslations("learning.home");
  const learning = await getTranslations("learning");
  const locale = await getLocale();
  const classes = await getMyClasses(role, profileId);
  const assignments = await getAssignments(classes.map(({ id }) => id));
  const now = new Date();
  const isToday = (moment: string) => jakartaDate(new Date(moment)) === jakartaDate(now);

  const className = (classId: string) => {
    const found = classes.find(({ id }) => id === classId);
    return found ? learning("classLine", { code: localized(found.name, locale), section: found.section }) : null;
  };

  const items = assignments.filter((item) =>
    role === "student"
      ? isTaskDueSoon(timingOf(item), now, 7)
      : isPastDue(item.dueAt, now) && !item.scoresPublishedAt && countWaiting(item) > 0,
  );

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t(role === "student" ? "tasks" : "toGrade")}</h2>
      {items.length === 0 ? (
        <p className="text-muted-foreground">{t(role === "student" ? "noTasks" : "nothingToGrade")}</p>
      ) : (
        <ul className="divide-y rounded-md border bg-surface">
          {items.map((item) => (
            <li key={item.id} className="flex flex-col gap-2 p-4 md:flex-row md:items-center md:justify-between">
              <div className="min-w-0">
                <h3 className="font-medium">
                  <Link
                    href={`/${role}/classes/${item.classId}/assignments/${item.id}`}
                    className="inline-flex min-h-11 min-w-11 items-center [overflow-wrap:anywhere] underline-offset-4 hover:underline"
                  >
                    {item.title}
                  </Link>
                </h3>
                <p className="text-sm">{className(item.classId)}</p>
                <DueLine dueAt={item.dueAt} />
                {role === "student" ? <GroupNote assignment={item} /> : null}
              </div>
              {role === "student" ? (
                <div>
                  <StatusBadge status={`assignment.${submissionState(timingOf(item), now, isToday)}`} />
                </div>
              ) : (
                <p className="shrink-0 text-sm font-medium tabular-nums">{t("count", { count: countWaiting(item) })}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** The newest announcements this person may read. Shows nothing when there are none. */
export async function HomeAnnouncements() {
  const t = await getTranslations("learning.announcements");
  const items = await getAnnouncements({
    since: atJakarta(addDays(jakartaDate(new Date()), -RECENT_DAYS), "00:00"),
    limit: MOST_ANNOUNCEMENTS,
  });
  if (items.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t("recent")}</h2>
      <AnnouncementList items={items} showTarget />
    </section>
  );
}
