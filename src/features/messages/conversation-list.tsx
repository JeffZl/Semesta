import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";

import { Avatar } from "@/components/avatar";
import { SHORT_DAY, TIME } from "@/i18n/formats";
import { cn } from "@/lib/utils";

import type { Conversation } from "./queries";

type Props = { role: "student" | "lecturer"; items: readonly Conversation[]; current?: string };

export function ConversationList({ role, items, current }: Props) {
  const t = useTranslations("messages");
  const format = useFormatter();
  return (
    <ul aria-label={t("list")} className="divide-y rounded-md border bg-surface">
      {items.map((item) => (
        <li key={item.personId}>
          <Link
            href={`/${role}/messages/${item.personId}`}
            aria-current={item.personId === current ? "page" : undefined}
            className="flex min-h-14 items-start gap-3 rounded-md px-4 py-3 hover:bg-accent aria-[current=page]:bg-accent"
          >
            <Avatar name={item.name} />
            <span className="min-w-0 flex-1">
              <span className={cn("block [overflow-wrap:anywhere]", item.unread > 0 && "font-bold")}>{item.name}</span>
              <span className="line-clamp-1 text-muted-foreground [overflow-wrap:anywhere]">
                {item.isLastMine ? t("yours", { text: item.lastBody }) : item.lastBody}
              </span>
              <span className="block text-sm text-muted-foreground tabular-nums">
                {format.dateTime(new Date(item.lastAt), { ...SHORT_DAY, ...TIME })}
              </span>
            </span>
            {item.unread > 0 ? (
              <span className="shrink-0 rounded-md bg-primary px-2 py-1 text-xs font-medium text-primary-foreground tabular-nums">
                {t("unread", { count: item.unread })}
              </span>
            ) : null}
          </Link>
        </li>
      ))}
    </ul>
  );
}
