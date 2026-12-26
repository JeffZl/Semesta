import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { classPath, type ClassRole } from "@/features/learning/class-frame";
import { SHORT_DAY, TIME } from "@/i18n/formats";

import { AskDialog } from "./ask-dialog";
import { BestMark } from "./best-mark";
import { LiveUpdates } from "./live-updates";
import { getLiveVersion, getQuestions, isPostingStopped } from "./queries";
import { StoppedNote } from "./stopped-note";

/** The questions of a class. Only for its students, its lecturer, and an assistant, who only answers. */
export async function DiscussionTab({ role, classId }: { role: Exclude<ClassRole, "admin">; classId: string }) {
  const version = await getLiveVersion("class", classId);
  const [t, format, questions, isStopped] = await Promise.all([
    getTranslations("discussion"),
    getFormatter(),
    getQuestions(classId),
    isPostingStopped(),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <LiveUpdates kind="class" id={classId} version={version} />
      <p className="max-w-[70ch] text-muted-foreground">{t("hint")}</p>
      {isStopped ? <StoppedNote /> : role === "assistant" ? null : <AskDialog classId={classId} />}
      {questions.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="divide-y rounded-md border bg-surface">
          {questions.map((item) => (
            <li
              key={item.id}
              className="flex flex-col gap-2 p-4 md:flex-row md:items-start md:justify-between md:gap-6"
            >
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <h2 className="font-medium">
                  <Link
                    href={`${classPath(role, classId)}/discussion/${item.id}`}
                    className="inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline"
                  >
                    {item.title}
                  </Link>
                </h2>
                <p className="line-clamp-2 max-w-[70ch] text-muted-foreground">{item.body}</p>
                <p className="text-sm text-muted-foreground tabular-nums">
                  {t(item.isByLecturer ? "byLecturer" : item.isByAssistant ? "byAssistant" : "by", {
                    name: item.author,
                  })}
                  <span className="block">
                    {t("lastAt", { time: format.dateTime(new Date(item.lastAt), { ...SHORT_DAY, ...TIME }) })}
                  </span>
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2 md:min-h-11 md:flex-col md:items-end">
                <span className="text-sm tabular-nums">{t("answers", { count: item.answers })}</span>
                {item.hasBestAnswer ? <BestMark /> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
