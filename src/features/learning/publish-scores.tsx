import { getFormatter, getTranslations } from "next-intl/server";

import { TIME } from "@/i18n/formats";
import { isPastDue } from "@/lib/academic/assignments";

import { publishScores } from "./actions";
import { ConfirmButton } from "./confirm-button";
import type { Assignment } from "./queries";

type Props = { assignment: Assignment; canGrade: boolean; waiting: number };

/** The button that shows the scores to the students, or when that happened. */
export async function PublishScores({ assignment, canGrade, waiting }: Props) {
  const t = await getTranslations("learning.grading");
  const format = await getFormatter();
  if (assignment.scoresPublishedAt) {
    const time = format.dateTime(new Date(assignment.scoresPublishedAt), { day: "numeric", month: "short", ...TIME });
    return <p className="text-sm text-muted-foreground">{t("published", { time })}</p>;
  }
  if (!canGrade) return null;
  if (!isPastDue(assignment.dueAt, new Date())) {
    return <p className="text-sm text-muted-foreground">{t("publishLater")}</p>;
  }
  return (
    <ConfirmButton
      isDestructive={false}
      label={t("publish")}
      title={t("publishTitle")}
      body={t("publishBody", { count: waiting })}
      confirm={t("publish")}
      action={publishScores.bind(null, assignment.id)}
    />
  );
}
