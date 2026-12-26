import { Check, X } from "lucide-react";
import type { Metadata } from "next";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { FactList } from "@/components/fact-list";
import { createPostName } from "@/features/assistants/parts";
import { verifyAssistant, type AssistantCertificate } from "@/features/assistants/queries";
import { verifyCertificate } from "@/features/events/queries";
import { VerifyForm } from "@/features/events/verify-form";
import { verifyOrientation, type OrientationCertificate } from "@/features/first-year/queries";
import { verifyGraduation, type VerifiedGraduation } from "@/features/graduation/queries";
import { verifyLetter } from "@/features/services/queries";
import { FULL_DATE } from "@/i18n/formats";
import { localized } from "@/i18n/localized";
import { atJakarta } from "@/lib/academic/dates";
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
  const letter = code && !certificate ? await verifyLetter(code) : null;
  const graduation = code && !certificate && !letter ? await verifyGraduation(code) : null;
  const orientation = code && !certificate && !letter && !graduation ? await verifyOrientation(code) : null;
  const assistant = code && !certificate && !letter && !graduation && !orientation ? await verifyAssistant(code) : null;

  if (!code || !(certificate || letter || graduation || orientation || assistant)) {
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
  const shownCode = { key: "code", label: t("code"), value: showCertificateCode(code) };
  const facts = letter
    ? [...(await letterFacts(letter)), shownCode]
    : certificate
      ? [
          { key: "name", label: t("name"), value: certificate.name },
          { key: "event", label: t("event"), value: certificate.title },
          { key: "kind", label: events("form.kind"), value: events(`kinds.${certificate.kind}`) },
          {
            key: "date",
            label: events("facts.date"),
            value: format.dateTime(new Date(certificate.startsAt), FULL_DATE),
          },
          { key: "location", label: events("facts.location"), value: certificate.location },
          shownCode,
        ]
      : graduation
        ? [...(await graduationFacts(graduation)), shownCode]
        : orientation
          ? [...(await orientationFacts(orientation)), shownCode]
          : assistant
            ? [...(await assistantFacts(assistant)), shownCode]
            : [];
  return (
    <>
      <div className="flex flex-col gap-3">
        <Check aria-hidden className="size-12 text-present" />
        <h1 className="text-xl font-bold">{t(letter ? "letterFound" : graduation ? "graduationFound" : "found")}</h1>
        <p className="text-muted-foreground">{t("foundBody")}</p>
      </div>
      <FactList facts={facts} />
      <p className="font-medium">{t("demo")}</p>
    </>
  );
}

async function letterFacts(letter: NonNullable<Awaited<ReturnType<typeof verifyLetter>>>) {
  const t = await getTranslations("events.verify");
  const papers = await getTranslations("grades.paper");
  const names = await getTranslations("semester");
  const format = await getFormatter();
  const locale = await getLocale();
  return [
    { key: "name", label: t("name"), value: letter.name },
    { key: "kind", label: t("document"), value: t(`letters.${letter.kind}`) },
    { key: "program", label: papers("program"), value: localized(letter.program, locale) },
    {
      key: "semester",
      label: t("activeIn"),
      value: names("name", { term: names(`terms.${letter.term}`), year: letter.year }),
    },
    ...(letter.recipient ? [{ key: "recipient", label: t("recipient"), value: letter.recipient }] : []),
    { key: "issued", label: t("issued"), value: format.dateTime(new Date(letter.issuedAt), FULL_DATE) },
  ];
}

async function orientationFacts({ name, program, degree, year, issuedAt }: OrientationCertificate) {
  const t = await getTranslations("events.verify");
  const papers = await getTranslations("grades.paper");
  const certificates = await getTranslations("firstYear.certificate");
  const format = await getFormatter();
  return [
    { key: "name", label: t("name"), value: name },
    { key: "kind", label: t("document"), value: certificates("title", { year: String(year) }) },
    { key: "program", label: papers("program"), value: `${localized(program, await getLocale())} (${degree})` },
    { key: "issued", label: t("issued"), value: format.dateTime(new Date(issuedAt), FULL_DATE) },
  ];
}

async function assistantFacts({ name, program, degree, post, hours, year, term, endedOn }: AssistantCertificate) {
  const t = await getTranslations("events.verify");
  const papers = await getTranslations("grades.paper");
  const texts = await getTranslations("assistants");
  const semester = await getTranslations("semester");
  const format = await getFormatter();
  return [
    { key: "name", label: t("name"), value: name },
    {
      key: "kind",
      label: t("document"),
      value: texts(post.classId === null ? "certificate.unit" : "certificate.class"),
    },
    { key: "post", label: texts("certificate.post"), value: (await createPostName())(post) },
    { key: "program", label: papers("program"), value: `${localized(program, await getLocale())} (${degree})` },
    {
      key: "work",
      label: texts("certificate.hours"),
      value: texts("certificate.work", {
        semester: semester("name", { term: semester(`terms.${term}`), year }),
        hours,
      }),
    },
    {
      key: "issued",
      label: t("issued"),
      value: format.dateTime(atJakarta(endedOn, "12:00"), FULL_DATE),
    },
  ];
}

async function graduationFacts(graduation: VerifiedGraduation) {
  const t = await getTranslations("events.verify");
  const papers = await getTranslations("grades.paper");
  const predicates = await getTranslations("graduation.predicate");
  const format = await getFormatter();
  const locale = await getLocale();
  return [
    { key: "name", label: t("name"), value: graduation.name },
    { key: "kind", label: t("document"), value: t("graduation") },
    {
      key: "program",
      label: papers("program"),
      value: `${localized(graduation.program, locale)} (${graduation.degree})`,
    },
    {
      key: "date",
      label: t("graduatedOn"),
      value: format.dateTime(new Date(graduation.graduatedAt), FULL_DATE),
    },
    { key: "predicate", label: t("predicate"), value: predicates(graduation.predicate ?? "none") },
  ];
}
