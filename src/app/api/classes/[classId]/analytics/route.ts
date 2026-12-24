import { getTranslations } from "next-intl/server";

import { getAnalytics } from "@/features/analytics/queries";
import { getReasonText } from "@/features/analytics/reasons";
import { percent } from "@/lib/academic/analytics";
import { getProfile } from "@/lib/auth/session";
import { toCsv } from "@/lib/csv";

const refuse = (code: string, status: number) => Response.json({ code }, { status });

/** The student table of one class as a CSV file. The database refuses everyone but its lecturer and admins. */
export async function GET(_request: Request, { params }: { params: Promise<{ classId: string }> }) {
  if (!(await getProfile())) return refuse("not_allowed", 401);
  const { classId } = await params;
  const analytics = await getAnalytics(classId);
  if (!analytics) return refuse("not_found", 404);

  const t = await getTranslations("analytics");
  const reasonText = await getReasonText();
  const csv = toCsv([
    [
      t("name"),
      t("nim"),
      t("absences"),
      `${t("attendance")} (%)`,
      t("missing"),
      t("average2"),
      t("final"),
      t("reasonsColumn"),
    ],
    ...analytics.students.map((row) => [
      row.name,
      row.nim,
      row.absences,
      percent(row.attended, row.expected),
      row.missing,
      row.averageScore,
      row.letter,
      row.reasons.map(reasonText).join("; "),
    ]),
  ]);
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="semesta-class.csv"',
      "cache-control": "private, no-store",
    },
  });
}
