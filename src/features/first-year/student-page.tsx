import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { TabLinks } from "@/components/tab-links";

import { CampusInfo } from "./campus";
import { Checklist } from "./checklist";
import { Orientation } from "./orientation";
import { getFirstYears } from "./queries";

const VIEWS = ["steps", "orientation", "campus"] as const;

/** Mahasiswa Baru: what to do first, the PKKMB, and how the campus works. Only for first-year students. */
export async function FirstYearPage({ view: asked }: { view: string | string[] | undefined }) {
  const own = (await getFirstYears())[0];
  if (!own) notFound();
  const t = await getTranslations("firstYear");
  const nav = await getTranslations("nav.items");
  const view = VIEWS.find((value) => value === asked) ?? "steps";
  return (
    <div className="flex max-w-220 flex-col gap-6">
      <h1 className="text-xl font-bold">{nav("firstYear.label")}</h1>
      <TabLinks
        label={t("views.label")}
        current={view}
        options={VIEWS.map((value) => ({
          value,
          label: t(`views.${value}`),
          href: `/student/first-year?view=${value}`,
        }))}
      />
      {view === "steps" ? <Checklist own={own} /> : view === "orientation" ? <Orientation own={own} /> : <CampusInfo />}
    </div>
  );
}
