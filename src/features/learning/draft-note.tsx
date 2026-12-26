import { useTranslations } from "next-intl";

import type { ClassRole } from "./class-frame";
import type { Assignment } from "./queries";

type Result = { score: number | null; isDraft: boolean };

/** The lecturer always, and an assistant until the lecturer gives a score or publishes them. The database checks too. */
export const canGrade = (role: ClassRole, { scoresPublishedAt }: Assignment, { score, isDraft }: Result): boolean =>
  role === "lecturer" || (role === "assistant" && scoresPublishedAt === null && (score === null || isDraft));

/** Below a score that an assistant prepared. */
export function DraftNote({ isShown }: { isShown: boolean }) {
  const t = useTranslations("learning.grading");
  return isShown ? (
    <span className="block text-sm font-normal whitespace-normal text-muted-foreground">{t("draft")}</span>
  ) : null;
}
