import { getTranslations } from "next-intl/server";

import { TabLinks } from "@/components/tab-links";
import { navMetadata, PageHeader, type Search } from "@/features/admin/page-parts";
import { CandidateList, CeremonyList, TracerTotals } from "@/features/graduation/admin-lists";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("graduation");

const VIEWS = ["candidates", "ceremony", "tracer"] as const;

export default async function Page({ searchParams }: { searchParams: Search }) {
  await requireRole("admin");
  const t = await getTranslations("graduation");
  const nav = await getTranslations("nav.items");
  const { view: asked } = await searchParams;
  const view = VIEWS.find((value) => value === asked) ?? "candidates";
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={nav("graduation.label")} />
      <TabLinks
        label={t("views.label")}
        current={view}
        options={VIEWS.map((value) => ({ value, label: t(`views.${value}`), href: `/admin/graduation?view=${value}` }))}
      />
      {view === "candidates" ? <CandidateList /> : view === "ceremony" ? <CeremonyList /> : <TracerTotals />}
    </div>
  );
}
