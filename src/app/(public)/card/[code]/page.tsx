import { Check, X } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { FactList } from "@/components/fact-list";
import { StatusBadge } from "@/components/status-badge";
import { getCard } from "@/features/card/queries";
import { FULL_DATE, TIME } from "@/i18n/formats";
import { localized } from "@/i18n/localized";
import { verifyCardCode } from "@/lib/card/card-code";
import { env } from "@/lib/env";

/** The page names a person, so search engines leave it out. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("card.check");
  return { title: t("title"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

/** Behind the QR code of a KTM. The signature in the address is the permission, for a few minutes. */
export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const t = await getTranslations("card.check");
  const now = new Date();
  const check = verifyCardCode((await params).code, now, env.attendanceQrSecret());
  const card = check.ok ? await getCard(check.studentId) : null;
  if (!card) {
    const reason = check.ok ? "invalid" : check.reason;
    return (
      <div className="flex flex-col gap-3">
        <X aria-hidden className="size-12 text-absent" />
        <h1 className="text-xl font-bold">{t(`${reason}.title`)}</h1>
        <p className="max-w-[60ch] text-muted-foreground">{t(`${reason}.body`)}</p>
      </div>
    );
  }
  const papers = await getTranslations("grades.paper");
  const profile = await getTranslations("profile");
  const format = await getFormatter();
  const locale = await getLocale();
  // Someone who left keeps the profile page, but not a valid card.
  const isValid = card.status !== "graduated" && card.status !== "withdrawn";
  return (
    <>
      <div className="flex flex-col gap-3">
        {isValid ? (
          <Check aria-hidden className="size-12 text-present" />
        ) : (
          <X aria-hidden className="size-12 text-absent" />
        )}
        <h1 className="text-xl font-bold">{t(isValid ? "valid" : "left")}</h1>
        <p className="text-muted-foreground">
          {t("checkedAt", { time: format.dateTime(now, { ...FULL_DATE, ...TIME }) })}
        </p>
      </div>
      <FactList
        facts={[
          { key: "name", label: papers("name"), value: card.name },
          { key: "nim", label: papers("nim"), value: card.nim },
          {
            key: "program",
            label: papers("program"),
            value: `${localized(card.program, locale)} (${card.degree})`,
          },
          { key: "entry", label: profile("entryYear"), value: String(card.entryYear) },
          { key: "status", label: profile("status"), value: <StatusBadge status={`student.${card.status}`} /> },
        ]}
      />
      <p className="font-medium">{t("demo")}</p>
    </>
  );
}
