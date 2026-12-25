import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";

import { LiveClassButton } from "@/features/demo/live-class-button";
import { PostingSwitch } from "@/features/demo/posting-switch";
import { ReplaceDataForm } from "@/features/demo/replace-data-form";
import { getDemoState } from "@/features/demo/service";
import { requireRole } from "@/lib/auth/session";
import { env } from "@/lib/env";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("demoPanel");
  return { title: t("title") };
}

export default async function DemoPage() {
  const profile = await requireRole("admin");
  if (!env.isDemoMode()) notFound();

  const t = await getTranslations("demoPanel");
  const format = await getFormatter();
  const { period, generatedAt, isPostingStopped } = await getDemoState();

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-xl font-bold">{t("title")}</h1>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{t("current.title")}</h2>
        {generatedAt ? (
          <dl className="grid gap-x-8 gap-y-2 md:grid-cols-[max-content_1fr]">
            <dt className="text-muted-foreground">{t("current.period")}</dt>
            <dd className="font-medium">{t(`periods.${period}.name`)}</dd>
            <dt className="text-muted-foreground">{t("current.generatedAt")}</dt>
            <dd className="font-medium tabular-nums">
              {format.dateTime(new Date(generatedAt), { dateStyle: "long", timeStyle: "short" })}
            </dd>
          </dl>
        ) : (
          <p className="text-muted-foreground">{t("current.empty")}</p>
        )}
      </section>

      <section className="flex flex-col gap-4 border-t pt-6">
        <div className="flex max-w-[70ch] flex-col gap-1">
          <h2 className="text-lg font-bold">{t("live.title")}</h2>
          <p className="text-muted-foreground">{t("live.hint")}</p>
        </div>
        <LiveClassButton />
      </section>

      <section className="flex flex-col gap-4 border-t pt-6">
        <div className="flex max-w-[70ch] flex-col gap-1">
          <h2 className="text-lg font-bold">{t("posting.title")}</h2>
          <p className="font-medium">{t(isPostingStopped ? "posting.stopped" : "posting.allowed")}</p>
          <p className="text-muted-foreground">{t(profile.is_owner ? "posting.hint" : "posting.ownerOnly")}</p>
        </div>
        {profile.is_owner ? <PostingSwitch isStopped={isPostingStopped} /> : null}
      </section>

      <section className="flex flex-col gap-4 border-t pt-6">
        <div className="flex max-w-[70ch] flex-col gap-1">
          <h2 className="text-lg font-bold">{t("replace.title")}</h2>
          <p className="text-muted-foreground">{t(profile.is_owner ? "replace.hint" : "replace.ownerOnly")}</p>
        </div>
        {profile.is_owner ? <ReplaceDataForm currentPeriod={period} /> : null}
      </section>
    </div>
  );
}
