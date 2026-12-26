import { useFormatter, useLocale, useTranslations } from "next-intl";

import { Person } from "@/components/avatar";
import { StatusBadge } from "@/components/status-badge";
import { localized } from "@/i18n/localized";

import type { Mbkm } from "./queries";

type Props = {
  mbkm: Mbkm;
  /** The student reads their own, so it needs no name. */
  isOwn?: boolean;
  /** Folded away in long lists, except what waits for a decision. */
  isOpen?: boolean;
  children?: React.ReactNode;
};

/** One MBKM: where, what for, which courses it replaces, and the grades once they are there. */
export function MbkmCard({ mbkm, isOwn = false, isOpen = false, children }: Props) {
  const t = useTranslations("mbkm");
  const names = useTranslations("semester");
  const locale = useLocale();
  const format = useFormatter();
  const { term, year } = mbkm.semester;
  const Place = isOwn ? "h2" : "h3";
  const notes = [
    ["advisorNote", mbkm.advisorNote],
    ["note", mbkm.note],
  ] as const;

  return (
    <article className="flex flex-col gap-4 rounded-md border bg-surface p-4 md:p-6">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {isOwn ? null : (
            <Person name={mbkm.studentName} detail={mbkm.nim}>
              {mbkm.studentName}
            </Person>
          )}
          <StatusBadge status={`mbkm.${mbkm.status}`} />
        </div>
        <div>
          <Place className="text-lg font-bold [overflow-wrap:anywhere]">{mbkm.place}</Place>
          <p className="text-muted-foreground">
            {t("where", { kind: t(`kinds.${mbkm.kind}`), location: mbkm.location })}
          </p>
          <p className="text-muted-foreground">
            {t("when", { semester: names("name", { term: names(`terms.${term}`), year }), sks: mbkm.sks })}
          </p>
        </div>
      </header>
      {isOwn ? <p className="max-w-[70ch]">{t(`next.${mbkm.status}`)}</p> : null}
      {notes.map(([key, note]) =>
        note ? (
          <p key={key} className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line">
            {t(mbkm.status === "rejected" && key === "note" ? "rejectNote" : key, { note })}
          </p>
        ) : null,
      )}
      <details open={isOpen}>
        <summary className="min-h-11 cursor-pointer py-2.5 font-medium">{t("details")}</summary>
        <div className="flex flex-col gap-4">
          <dl className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <dt className="text-sm text-muted-foreground">{t("plan")}</dt>
              <dd className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line">{mbkm.plan}</dd>
            </div>
            {isOwn ? null : (
              <div>
                <dt className="text-sm text-muted-foreground">{t("program")}</dt>
                <dd>{localized(mbkm.program, locale)}</dd>
              </div>
            )}
            <div>
              <dt className="text-sm text-muted-foreground">{t("supervisor")}</dt>
              <dd>{mbkm.supervisor ?? t("noSupervisor")}</dd>
            </div>
          </dl>
          <div>
            <h4 className="text-sm text-muted-foreground">{t("replaces")}</h4>
            <ul className="divide-y">
              {mbkm.courses.map((course) => (
                <li key={course.id} className="flex items-baseline justify-between gap-4 py-2">
                  <span className="min-w-0">
                    {localized(course.name, locale)}
                    <span className="block text-sm text-muted-foreground">
                      {t("courseLine", { code: course.code, sks: course.sks })}
                    </span>
                  </span>
                  {course.score === null || course.letter === null ? null : (
                    <span className="shrink-0 font-bold tabular-nums">
                      {t("result", { letter: course.letter, score: format.number(course.score) })}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </details>
      {children ? <div className="flex flex-wrap gap-3">{children}</div> : null}
    </article>
  );
}
