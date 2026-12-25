import { getFormatter, getTranslations } from "next-intl/server";

import type { Mark } from "@/features/attendance/types";
import { LONG_DAY, TIME } from "@/i18n/formats";
import { canWriteJournal } from "@/lib/academic/journal";
import type { SessionType } from "@/lib/academic/session-strip";

import { JournalDialog } from "./journal-dialog";
import { getJournal } from "./queries";

type Props = {
  role: "lecturer" | "admin";
  session: {
    id: string;
    type: SessionType;
    startsAt: string;
    endsAt: string;
    isCancelled: boolean;
    topic: string | null;
  };
  marks: readonly Mark[];
};

/** Berita Acara Perkuliahan: the plan and the attendance beside what was taught. Only for lectures that have started. */
export async function JournalSection({ role, session, marks }: Props) {
  const now = new Date();
  // Whether it is a lecture that took place. The final grades only close the form.
  if (!canWriteJournal(session, { isFinal: false, now })) return null;
  const t = await getTranslations("journal");
  const attendance = await getTranslations("attendance.sessions");
  const format = await getFormatter();
  const { journal, isFinal } = await getJournal(session.id);
  const canWrite = role === "lecturer" && canWriteJournal(session, { isFinal, now });
  const count = (status: Mark["status"]) => marks.filter((mark) => mark.status === status).length;
  const facts = [
    { key: "topic", value: session.topic },
    {
      key: "attendance",
      value:
        marks.length > 0
          ? attendance("counts", {
              present: count("present"),
              late: count("late"),
              excused: count("excused"),
              absent: count("absent"),
            })
          : attendance("none"),
    },
    { key: "taught", value: journal?.taught },
    { key: "note", value: journal?.note },
  ] as const;

  return (
    <section className="flex flex-col gap-4 rounded-md border bg-surface p-4">
      <div>
        <h2 className="text-lg font-bold">{t("title")}</h2>
        <p className="text-sm text-muted-foreground">
          {journal
            ? t("updated", { time: format.dateTime(new Date(journal.updatedAt), { ...LONG_DAY, ...TIME }) })
            : t(canWrite ? "empty" : "none")}
        </p>
      </div>
      <dl className="grid gap-x-8 gap-y-3 md:grid-cols-[max-content_1fr]">
        {facts
          .filter(({ value }) => value)
          .map(({ key, value }) => (
            <div key={key} className="md:contents">
              <dt className="text-sm text-muted-foreground md:text-base">{t(key)}</dt>
              <dd className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line tabular-nums">{value}</dd>
            </div>
          ))}
      </dl>
      {canWrite ? (
        <div>
          <JournalDialog
            sessionId={session.id}
            taught={journal?.taught ?? session.topic ?? ""}
            note={journal?.note ?? ""}
            isNew={!journal}
          />
        </div>
      ) : null}
    </section>
  );
}
