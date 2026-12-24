import { Check, X } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";

import { verifyCertificate } from "@/features/events/queries";
import { VerifyForm } from "@/features/events/verify-form";
import { FULL_DATE } from "@/i18n/formats";
import { readCertificateCode, showCertificateCode } from "@/lib/academic/events";

/** The page names a person, so search engines leave it out. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("events.verify");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const t = await getTranslations("events.verify");
  const events = await getTranslations("events");
  const format = await getFormatter();
  const code = readCertificateCode((await params).code);
  const certificate = code ? await verifyCertificate(code) : null;

  if (!certificate) {
    return (
      <>
        <div className="flex flex-col gap-3">
          <X aria-hidden className="size-12 text-absent" />
          <h1 className="text-xl font-bold">{t("notFound")}</h1>
          <p className="text-muted-foreground">{t("notFoundBody")}</p>
        </div>
        <VerifyForm code={code ? showCertificateCode(code) : ""} />
      </>
    );
  }
  const facts = [
    { key: "name", label: t("name"), value: certificate.name },
    { key: "event", label: t("event"), value: certificate.title },
    { key: "kind", label: events("form.kind"), value: events(`kinds.${certificate.kind}`) },
    { key: "date", label: events("facts.date"), value: format.dateTime(new Date(certificate.startsAt), FULL_DATE) },
    { key: "location", label: events("facts.location"), value: certificate.location },
    { key: "code", label: t("code"), value: showCertificateCode(certificate.code) },
  ];
  return (
    <>
      <div className="flex flex-col gap-3">
        <Check aria-hidden className="size-12 text-present" />
        <h1 className="text-xl font-bold">{t("found")}</h1>
        <p className="text-muted-foreground">{t("foundBody")}</p>
      </div>
      <dl className="divide-y border-y">
        {facts.map(({ key, label, value }) => (
          <div key={key} className="flex flex-col gap-1 py-3 md:flex-row md:gap-6">
            <dt className="text-muted-foreground md:w-40 md:shrink-0">{label}</dt>
            <dd className="min-w-0 font-medium [overflow-wrap:anywhere] tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="font-medium">{t("demo")}</p>
    </>
  );
}
