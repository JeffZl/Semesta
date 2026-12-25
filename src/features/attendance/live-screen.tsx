"use client";

import { Dialog as DialogPrimitive } from "radix-ui";
import { useFormatter, useTranslations } from "next-intl";

import { Person } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import { TIME } from "@/i18n/formats";

import { QrDisplay } from "./qr-display";

type Props = {
  title: string;
  subtitle: string;
  /** Everyone who may come. */
  total: number;
  arrivals: readonly { id: string; name: string; checkedInAt: string; badge?: React.ReactNode }[];
  code: { code: string; elapsed: number; duration: number } | undefined;
  /** What to say when there is no code. */
  empty: string | null;
  action?: React.ReactNode;
  onHide: () => void;
};

/** The whole screen for the projector: the code as large as the shorter side allows, and who is here. */
export function LiveScreen({ title, subtitle, total, arrivals, code, empty, action, onHide }: Props) {
  const t = useTranslations("attendance");
  const format = useFormatter();
  const here = arrivals.toSorted((a, b) => b.checkedInAt.localeCompare(a.checkedInAt));

  return (
    <DialogPrimitive.Root open onOpenChange={onHide}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-50 flex flex-col gap-4 overflow-y-auto bg-background p-4 outline-none landscape:overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <DialogPrimitive.Title className="text-lg font-bold">{title}</DialogPrimitive.Title>
              <p className="text-sm text-muted-foreground">{subtitle}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={onHide}>
                {t("hideQr")}
              </Button>
              {action}
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col items-center gap-4 landscape:flex-row landscape:items-start landscape:gap-8">
            <div className="w-[min(calc(100vw-2rem),calc(100dvh-14rem))] shrink-0 landscape:w-[min(calc(100dvh-7rem),60vw)]">
              {code ? (
                <QrDisplay {...code} />
              ) : (
                <p
                  role="status"
                  className="flex aspect-square w-full items-center justify-center rounded-md border bg-surface p-8 text-center"
                >
                  {empty}
                </p>
              )}
            </div>
            <section className="flex min-h-0 w-full flex-1 flex-col gap-3 landscape:h-full">
              <p className="text-lg font-bold tabular-nums">{t("count", { here: here.length, total })}</p>
              {here.length === 0 ? <p className="text-muted-foreground">{t("waiting")}</p> : null}
              <ul aria-live="polite" className="divide-y landscape:min-h-0 landscape:overflow-y-auto">
                {here.map(({ id, name, checkedInAt, badge }) => (
                  <li
                    key={id}
                    className="flex min-h-12 animate-[check-in_200ms_ease-out] items-center justify-between gap-3 py-1 motion-reduce:animate-none"
                  >
                    <span className="min-w-0 font-medium">
                      <Person name={name} />
                    </span>
                    <span className="flex shrink-0 items-center gap-3">
                      <span className="text-sm text-muted-foreground tabular-nums">
                        {format.dateTime(new Date(checkedInAt), TIME)}
                      </span>
                      {badge}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
