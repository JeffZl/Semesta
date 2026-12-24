import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { ChineseFont } from "@/app/fonts/chinese-font";
import { LanguageSwitcher } from "@/components/language-switcher";
import { SessionStrip } from "@/components/session-strip";
import { StatusBadge, STATUSES } from "@/components/status-badge";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Button } from "@/components/ui/button";

import { LanguageSamples } from "./language-samples";
import { SAMPLES } from "./samples";

const STRIPS = ["midSemester", "finished", "notStarted", "withCancelled"] as const;
const BADGE_GROUPS = ["attendance", "session", "krs", "leave", "assignment", "bill", "student", "event"] as const;
const COLORS = [
  ["background", "bg-background"],
  ["surface", "bg-surface"],
  ["border", "bg-border"],
  ["text", "bg-foreground"],
  ["muted", "bg-muted-foreground"],
  ["primary", "bg-primary"],
  ["accent", "bg-live"],
  ["present", "bg-present"],
  ["late", "bg-late"],
  ["excused", "bg-excused"],
  ["absent", "bg-absent"],
] as const;
const SIZES = [
  [28, "text-xl"],
  [20, "text-lg"],
  [16, "text-base"],
  [14, "text-sm"],
  [12, "text-xs"],
] as const;
const WEIGHTS = [
  ["regular", "font-normal"],
  ["medium", "font-medium"],
  ["bold", "font-bold"],
] as const;
const NUMBERS = ["08:11", "19:40", "11:17"];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("devUi");
  return { title: t("title"), robots: { index: false } };
}

export default function DevUiPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <DevUi />;
}

function DevUi() {
  const t = useTranslations("devUi");

  return (
    <main className="mx-auto flex max-w-300 flex-col gap-12 px-4 py-8 md:px-8">
      <header className="flex flex-col gap-4">
        <h1 className="text-xl font-bold">{t("title")}</h1>
        <p className="max-w-[70ch] text-muted-foreground">{t("intro")}</p>
        <div className="flex flex-wrap gap-4">
          <LanguageSwitcher />
          <ThemeSwitcher />
        </div>
      </header>

      <Section title={t("strip.title")}>
        <h3 className="font-medium">{t("strip.large")}</h3>
        <div className="flex flex-col gap-8">
          {STRIPS.map((name) => (
            <div key={name} className="flex flex-col gap-2">
              <p className="text-sm text-muted-foreground">{t(`strip.${name}`)}</p>
              <SessionStrip cells={SAMPLES[name]} size="large" />
            </div>
          ))}
        </div>
        <h3 className="mt-4 font-medium">{t("strip.small")}</h3>
        <div className="grid gap-6 md:grid-cols-2">
          {STRIPS.map((name) => (
            <SessionStrip key={name} cells={SAMPLES[name]} />
          ))}
        </div>
        <h3 className="mt-4 font-medium">{t("strip.languages")}</h3>
        <ChineseFont />
        <LanguageSamples />
      </Section>

      <Section title={t("badges.title")}>
        <dl className="grid gap-6 md:grid-cols-2">
          {BADGE_GROUPS.map((group) => (
            <div key={group} className="flex flex-col gap-2">
              <dt className="text-sm text-muted-foreground">{t(`badges.${group}`)}</dt>
              <dd className="flex flex-wrap gap-2">
                {STATUSES.filter((status) => status.startsWith(`${group}.`)).map((status) => (
                  <StatusBadge key={status} status={status} />
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section title={t("buttons.title")}>
        <div className="flex flex-wrap gap-3">
          <Button>{t("buttons.primary")}</Button>
          <Button variant="outline">{t("buttons.secondary")}</Button>
          <Button variant="ghost">{t("buttons.quiet")}</Button>
          <Button variant="destructive">{t("buttons.destructive")}</Button>
          <Button disabled>{t("buttons.disabled")}</Button>
        </div>
      </Section>

      <Section title={t("colors.title")}>
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-6">
          {COLORS.map(([name, background]) => (
            <li key={name} className="flex flex-col gap-2 text-sm">
              <span aria-hidden className={`h-12 rounded-md border ${background}`} />
              {t(`colors.${name}`)}
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t("type.title")}>
        <div className="flex flex-col gap-3">
          {SIZES.map(([size, className]) => (
            <div key={size} className="flex flex-col gap-1 md:flex-row md:items-baseline md:gap-6">
              <span className="w-16 shrink-0 text-xs text-muted-foreground tabular-nums">{t("type.size", { size })}</span>
              <p className={className}>{t("type.sample")}</p>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-x-8 gap-y-2">
          {WEIGHTS.map(([name, className]) => (
            <p key={name} className={className}>
              {t(`type.${name}`)}
            </p>
          ))}
        </div>
        <div>
          <p className="text-sm text-muted-foreground">{t("type.numbers")}</p>
          <ul data-testid="aligned-numbers" className="w-fit tabular-nums">
            {NUMBERS.map((number) => (
              <li key={number}>
                <span>{number}</span>
              </li>
            ))}
          </ul>
        </div>
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t pt-6">
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}
