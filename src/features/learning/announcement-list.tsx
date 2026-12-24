import { useFormatter, useLocale, useTranslations } from "next-intl";

import { FULL_DATE } from "@/i18n/formats";
import { localized } from "@/i18n/localized";

import { deleteAnnouncement } from "./actions";
import { ConfirmButton } from "./confirm-button";
import type { Announcement } from "./queries";

type Props = { items: readonly Announcement[]; canDelete?: boolean; showTarget?: boolean };

export function AnnouncementList({ items, canDelete = false, showTarget = false }: Props) {
  const t = useTranslations("learning");
  const format = useFormatter();
  const locale = useLocale();

  const targetOf = ({ target }: Announcement) => {
    const name = localized(target?.name ?? null, locale);
    if (!target) return t("announcements.scope.all");
    return target.section ? t("classLine", { code: name, section: target.section }) : name;
  };

  return (
    <ul className="divide-y rounded-md border bg-surface">
      {items.map((item) => (
        <li key={item.id} className="flex items-start gap-3 p-4">
          <article className="flex min-w-0 flex-1 flex-col gap-1 [overflow-wrap:anywhere]">
            <h3 className="font-medium">{item.title}</h3>
            <p className="max-w-[70ch] whitespace-pre-line">{item.body}</p>
            <p className="text-sm text-muted-foreground">
              {format.dateTime(new Date(item.createdAt), FULL_DATE)}
              {showTarget ? <span className="block">{targetOf(item)}</span> : null}
            </p>
          </article>
          {canDelete ? (
            <ConfirmButton
              isIcon
              label={t("announcements.delete", { title: item.title })}
              title={t("announcements.deleteTitle", { title: item.title })}
              body={t("announcements.deleteBody")}
              confirm={t("announcements.confirmDelete")}
              action={deleteAnnouncement.bind(null, item.id)}
            />
          ) : null}
        </li>
      ))}
    </ul>
  );
}
