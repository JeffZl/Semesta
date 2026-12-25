import { useTranslations } from "next-intl";

import type { Assignment } from "@/features/learning/queries";

type Props = {
  assignment: Pick<Assignment, "groupRules" | "placed" | "scoresPublishedAt">;
  /** For lecturers: how many students the class has. Without it, the note is about the reader. */
  total?: number;
};

/** Says in a list that an assignment is for groups, and who still has none. */
export function GroupNote({ assignment, total }: Props) {
  const t = useTranslations("groups");
  if (!assignment.groupRules) return null;
  const missing = total === undefined ? (assignment.placed.length === 0 ? 1 : 0) : total - assignment.placed.length;
  return (
    <p className="text-sm text-muted-foreground">
      {t("mark")}
      {missing > 0 && !assignment.scoresPublishedAt ? (
        <span className="block font-medium text-late">
          {total === undefined ? t("noneShort") : t("board.unplaced", { count: missing })}
        </span>
      ) : null}
    </p>
  );
}
