import { getLocale, getTranslations } from "next-intl/server";

import { navMetadata, PageHeader } from "@/features/admin/page-parts";
import { getPrograms, rows } from "@/features/admin/queries";
import { AnnouncementDialog } from "@/features/learning/announcement-dialog";
import { AnnouncementList } from "@/features/learning/announcement-list";
import { getAnnouncements } from "@/features/learning/queries";
import { getActiveSemester } from "@/features/schedule/queries";
import { localized } from "@/i18n/localized";
import { requireRole } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

export const generateMetadata = navMetadata("announcements");

export default async function Page() {
  await requireRole("admin");
  const t = await getTranslations("learning");
  const nav = await getTranslations("nav.items");
  const locale = await getLocale();
  const semester = await getActiveSemester();
  const supabase = await createServerSupabase();
  const [items, programs, classes] = await Promise.all([
    getAnnouncements(),
    getPrograms(),
    semester
      ? supabase
          .from("classes")
          .select("id, section, courses!inner(code, name)")
          .eq("semester_id", semester.id)
          .then(rows)
      : [],
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={nav("announcements.label")}>
        <AnnouncementDialog
          programs={programs.map(({ id, name }) => ({ id, label: localized(name, locale) }))}
          classes={classes
            .map((row) => ({
              id: row.id,
              label: `${row.courses.code} ${t("classLine", {
                code: localized(row.courses.name, locale),
                section: row.section,
              })}`,
            }))
            .sort((a, b) => a.label.localeCompare(b.label))}
        />
      </PageHeader>
      {items.length > 0 ? (
        <AnnouncementList items={items} canDelete showTarget />
      ) : (
        <p className="text-muted-foreground">{t("announcements.empty")}</p>
      )}
    </div>
  );
}
