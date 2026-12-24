import { useFormatter, useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { SHORT_DAY, TIME } from "@/i18n/formats";
import { cn } from "@/lib/utils";

import { markAllRead } from "./actions";
import { useNotificationText } from "./notification-text";
import { getNotifications, type Notification } from "./queries";

/** Opening a notification marks it as read and goes to the page it is about. */
type Props = { profileId: string; role: "student" | "lecturer" | "parent" };

export async function NotificationsPage({ profileId, role }: Props) {
  const t = await getTranslations("notifications");
  const items = await getNotifications(profileId);
  const unread = items.filter(({ isRead }) => !isRead).length;
  const readAll = async () => {
    "use server";
    await markAllRead();
  };

  return (
    <div className="flex max-w-200 flex-col gap-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-xl font-bold">{t("title")}</h1>
          {items.length > 0 ? <p className="text-muted-foreground">{t("unread", { count: unread })}</p> : null}
        </div>
        {unread > 0 ? (
          <form action={readAll}>
            <Button type="submit" variant="outline">
              {t("markAll")}
            </Button>
          </form>
        ) : null}
      </div>
      {items.length > 0 ? (
        <NotificationList items={items} />
      ) : (
        <p className="max-w-[70ch] text-muted-foreground">{t("empty")}</p>
      )}
      <Button asChild variant="outline" className="self-start">
        <Link href={`/${role}/profile#device`}>{t("onDevice")}</Link>
      </Button>
    </div>
  );
}

function NotificationList({ items }: { items: readonly Notification[] }) {
  const t = useTranslations("notifications");
  const format = useFormatter();
  const text = useNotificationText();
  return (
    <ul className="divide-y rounded-md border bg-surface">
      {items.map((item) => (
        <li key={item.id}>
          <a
            href={`/api/notifications/${item.id}`}
            className="flex min-h-14 items-start justify-between gap-4 rounded-md px-4 py-3 underline-offset-4 hover:underline"
          >
            <span className="min-w-0 [overflow-wrap:anywhere]">
              <span className={cn("block", !item.isRead && "font-medium")}>{text(item.key, item.params)}</span>
              <span className="text-sm text-muted-foreground tabular-nums">
                {format.dateTime(new Date(item.createdAt), { ...SHORT_DAY, ...TIME })}
              </span>
            </span>
            {item.isRead ? null : (
              <span className="shrink-0 rounded-md bg-primary px-2 py-1 text-xs font-medium text-primary-foreground">
                {t("new")}
              </span>
            )}
          </a>
        </li>
      ))}
    </ul>
  );
}
