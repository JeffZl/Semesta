import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import type { Search } from "@/features/admin/page-parts";
import { VerifyForm } from "@/features/events/verify-form";
import { readCertificateCode } from "@/lib/academic/events";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("events.verify");
  return { title: t("title") };
}

export default async function Page({ searchParams }: { searchParams: Search }) {
  const t = await getTranslations("events.verify");
  const { code: typed } = await searchParams;
  const code = typeof typed === "string" ? typed : undefined;
  const found = code === undefined ? null : readCertificateCode(code);
  if (found) redirect(`/verify/${found}`);
  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="text-xl font-bold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("intro")}</p>
      </div>
      <VerifyForm code={code} hasError={code !== undefined} />
    </>
  );
}
