import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { getClass } from "@/features/learning/queries";
import { getAssistedClasses } from "@/features/schedule/queries";
import { TIME } from "@/i18n/formats";
import { jakartaDate } from "@/lib/academic/dates";

import { createPostName } from "./parts";

/** On Hari Ini of an Asisten Dosen, on a day that the class meets. */
export async function AssistantCallout({ profileId }: { profileId: string }) {
  const classId = (await getAssistedClasses())[0];
  const found = classId ? await getClass(classId, "assistant", profileId) : null;
  const now = new Date();
  const session = found?.sessions.find(
    (row) =>
      row.status === "scheduled" &&
      jakartaDate(new Date(row.starts_at)) === jakartaDate(now) &&
      new Date(row.ends_at) > now,
  );
  if (!found || !session) return null;
  const t = await getTranslations("assistants.home");
  const format = await getFormatter();
  const name = (await createPostName())({ classId: found.id, course: found.name, section: found.section });
  return (
    <section className="flex flex-col gap-3 rounded-md border bg-surface p-4 md:flex-row md:items-center md:justify-between">
      <p className="max-w-[70ch] tabular-nums">
        {t("today", {
          name,
          start: format.dateTime(new Date(session.starts_at), TIME),
          end: format.dateTime(new Date(session.ends_at), TIME),
        })}
      </p>
      <Button asChild className="self-start md:self-auto">
        <Link href={`/student/assistants/${found.id}/attendance/${session.id}`}>{t("openAttendance")}</Link>
      </Button>
    </section>
  );
}
