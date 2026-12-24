"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useRef } from "react";

import { addDays, atJakarta, type IsoDate } from "@/lib/academic/dates";
import { cn } from "@/lib/utils";

const SWIPE_DISTANCE = 48;

type Props = {
  monday: IsoDate;
  selected: IsoDate;
  today: IsoDate;
  busy: readonly IsoDate[];
  basePath: string;
  query: string;
};

/** The seven days of a week. Swiping left or right goes to the next or previous week. */
export function DateRow({ monday, selected, today, busy, basePath, query }: Props) {
  const t = useTranslations("schedule");
  const format = useFormatter();
  const router = useRouter();
  const startX = useRef<number | null>(null);
  const href = (date: IsoDate) => `${basePath}?date=${date}${query}`;

  return (
    <ol
      aria-label={t("pickDay")}
      className="grid touch-pan-y grid-cols-7"
      onTouchStart={(event) => {
        startX.current = event.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(event) => {
        const distance = startX.current === null ? 0 : (event.changedTouches[0]?.clientX ?? 0) - startX.current;
        startX.current = null;
        if (Math.abs(distance) >= SWIPE_DISTANCE)
          router.push(href(addDays(selected, distance < 0 ? 7 : -7)), { scroll: false });
      }}
    >
      {Array.from({ length: 7 }, (_, index) => addDays(monday, index)).map((date) => {
        const day = atJakarta(date, "12:00");
        const isBusy = busy.includes(date);
        return (
          <li key={date}>
            <Link
              href={href(date)}
              scroll={false}
              aria-current={date === selected ? "date" : undefined}
              className={cn(
                "flex min-h-16 flex-col items-center justify-center rounded-md text-sm",
                "aria-[current=date]:bg-primary aria-[current=date]:text-primary-foreground",
                date === today && "font-bold",
              )}
            >
              <span className="text-xs">{format.dateTime(day, { weekday: "short" })}</span>
              <span className="text-base tabular-nums">{format.dateTime(day, { day: "numeric" })}</span>
              <span aria-hidden className={cn("mt-1 h-1 w-4 rounded-full", isBusy && "bg-current")} />
              <span className="sr-only">
                {[date === today ? t("today") : "", isBusy ? t("hasClasses") : ""].filter(Boolean).join(", ")}
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
