import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { localized } from "@/i18n/localized";

import { EvaluationDialog } from "./evaluation-dialog";
import { getOpenEvaluations } from "./queries";

/** On the student's grades page: every class that waits for an evaluation. Usually nothing. */
export async function OpenEvaluations() {
  const open = await getOpenEvaluations();
  if (open.length === 0) return null;
  const t = await getTranslations("evaluations");
  const names = await getTranslations("semester");
  const locale = await getLocale();
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t("openTitle")}</h2>
      <p className="max-w-[70ch] text-muted-foreground">{t("anonymous")}</p>
      <ul className="divide-y rounded-md border bg-surface">
        {open.map((item) => {
          const course = localized(item.course, locale);
          return (
            <li key={item.classId} className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
              <div className="min-w-0">
                <h3 className="font-medium">{course}</h3>
                <p className="text-sm text-muted-foreground">
                  {item.lecturer}
                  <span className="block">{names("name", { term: names(`terms.${item.term}`), year: item.year })}</span>
                </p>
              </div>
              <div className="shrink-0">
                <EvaluationDialog classId={item.classId} course={course} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** On the student's home page. */
export async function EvaluationCallout() {
  const { length: count } = await getOpenEvaluations();
  if (count === 0) return null;
  const t = await getTranslations("evaluations");
  return (
    <section className="flex flex-col gap-3 rounded-md border bg-surface p-4 md:flex-row md:items-center md:justify-between">
      <p className="max-w-[70ch]">{t("callout", { count })}</p>
      <Button asChild variant="outline" className="self-start md:self-auto">
        <Link href="/student/grades">{t("fill")}</Link>
      </Button>
    </section>
  );
}
