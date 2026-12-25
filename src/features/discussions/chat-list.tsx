import { useFormatter, useTranslations } from "next-intl";

import { Avatar } from "@/components/avatar";
import { ConfirmButton } from "@/features/learning/confirm-button";
import { LONG_DAY, TIME } from "@/i18n/formats";
import { jakartaDate } from "@/lib/academic/dates";
import { cn } from "@/lib/utils";

import { deletePost } from "./actions";
import { ChatScroll } from "./chat-scroll";

/** The database returns at most this many. */
const NEWEST = 200;

export type ChatItem = { id: string; body: string; author?: string; isMine: boolean; at: string };

type Props = {
  label: string;
  empty: string;
  items: readonly ChatItem[];
  /** Which posts this person may delete. Personal messages have none. */
  canDelete?: "own" | "all";
  /** Off between two people, where every message would show the same picture. */
  hasPictures?: boolean;
};

/** Messages under their day. Plain text: an address in it is never a link. */
export function ChatList({ label, empty, items, canDelete, hasPictures = false }: Props) {
  const t = useTranslations("discussion");
  const format = useFormatter();
  if (items.length === 0) return <p className="text-muted-foreground">{empty}</p>;
  const last = items.at(-1)!;
  const dayOf = (item: ChatItem) => jakartaDate(new Date(item.at));

  return (
    <ChatScroll label={label} lastId={last.id} isLastMine={last.isMine}>
      {items.length >= NEWEST ? <p className="pb-3 text-center text-sm text-muted-foreground">{t("newest")}</p> : null}
      <ol className="flex flex-col gap-3">
        {items.map((item, index) => {
          const isNewDay = index === 0 || dayOf(items[index - 1]!) !== dayOf(item);
          const name = item.isMine ? t("you") : item.author;
          const time = format.dateTime(new Date(item.at), TIME);
          return (
            <li key={item.id} className="flex flex-col gap-3">
              {isNewDay ? (
                <p className="text-center text-sm text-muted-foreground">
                  {format.dateTime(new Date(item.at), LONG_DAY)}
                </p>
              ) : null}
              <div className={cn("flex max-w-[85%] items-start gap-2", item.isMine && "flex-row-reverse self-end")}>
                {hasPictures && !item.isMine && item.author ? <Avatar name={item.author} /> : null}
                <div className={cn("min-w-0 rounded-md border px-3 py-2", item.isMine ? "bg-muted" : "bg-background")}>
                  <p className="text-sm text-muted-foreground tabular-nums">
                    {name ? <span className="mr-2 font-medium text-foreground">{name}</span> : null}
                    {time}
                  </p>
                  <p className="[overflow-wrap:anywhere] whitespace-pre-line">{item.body}</p>
                </div>
                {canDelete === "all" || (canDelete === "own" && item.isMine) ? (
                  <ConfirmButton
                    isIcon
                    label={t("deleteOne", { name: name ?? "", time })}
                    title={t("deleteTitle")}
                    body={t("deleteBody")}
                    confirm={t("delete")}
                    action={deletePost.bind(null, item.id)}
                  />
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </ChatScroll>
  );
}
