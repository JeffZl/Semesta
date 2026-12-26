import { getTranslations } from "next-intl/server";

import { TabLinks } from "@/components/tab-links";
import { navMetadata, PageHeader, type Search } from "@/features/admin/page-parts";
import { DayList, GroupList, NoteList, StudentList } from "@/features/first-year/admin-lists";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("firstYear");

const VIEWS = ["students", "orientation", "groups", "campus"] as const;

export default async function Page({ searchParams }: { searchParams: Search }) {
  await requireRole("admin");
  const t = await getTranslations("firstYear.views");
  const nav = await getTranslations("nav.items");
  const { view: asked, only } = await searchParams;
  const view = VIEWS.find((value) => value === asked) ?? "students";
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={nav("firstYear.label")} />
      <TabLinks
        label={t("label")}
        current={view}
        options={VIEWS.map((value) => ({ value, label: t(value), href: `/admin/first-year?view=${value}` }))}
      />
      {view === "students" ? (
        <StudentList isOpenOnly={only === "open"} />
      ) : view === "orientation" ? (
        <DayList />
      ) : view === "groups" ? (
        <GroupList />
      ) : (
        <NoteList />
      )}
    </div>
  );
}
