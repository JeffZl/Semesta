import { getLocale, getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/status-badge";
import { localized } from "@/i18n/localized";
import type { StudentStatus } from "@/lib/academic/status";
import { initials } from "@/lib/initials";
import type { Json } from "@/lib/supabase/database.types";

import { CardQr } from "./card-qr";

type Props = {
  student: { name: string; nim: string; program: Json; degree: string };
  entryYear: number;
  status: StudentStatus;
};

/** The KTM. Initials instead of a photo, and a mark so nobody takes it for a real card. */
export async function StudentCard({ student, entryYear, status }: Props) {
  const t = await getTranslations("card");
  const papers = await getTranslations("grades.paper");
  const profile = await getTranslations("profile");
  const locale = await getLocale();
  const facts = [
    { key: "nim", label: papers("nim"), value: student.nim },
    { key: "entry", label: profile("entryYear"), value: String(entryYear) },
    { key: "program", label: papers("program"), value: `${localized(student.program, locale)} (${student.degree})` },
  ];
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t("title")}</h2>
      <article
        aria-label={t("title")}
        className="flex max-w-110 flex-col gap-5 rounded-md border border-muted-foreground bg-surface p-4 md:p-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-bold">{papers("university")}</p>
            <p className="text-sm text-muted-foreground">{t("name")}</p>
          </div>
          <span className="rounded-md border border-foreground px-2 py-1 text-xs font-bold">{papers("watermark")}</span>
        </div>
        <div className="flex gap-4">
          <span
            aria-hidden
            className="flex h-24 w-18 shrink-0 items-center justify-center rounded-md bg-primary text-xl font-bold text-primary-foreground"
          >
            {initials(student.name)}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <p className="text-lg leading-tight font-bold [overflow-wrap:anywhere]">{student.name}</p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              {facts.map(({ key, label, value }) => (
                <div key={key} className={key === "program" ? "col-span-2" : undefined}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="font-medium tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <StatusBadge status={`student.${status}`} />
          <CardQr />
        </div>
      </article>
    </section>
  );
}
