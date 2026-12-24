"use client";

import { Dialog as DialogPrimitive } from "radix-ui";
import { useFormatter, useTranslations } from "next-intl";

import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { TIME } from "@/i18n/formats";

import { CloseButton } from "./close-button";
import { QrDisplay } from "./qr-display";
import type { Mark } from "./types";

type Props = {
  sessionId: string;
  title: string;
  subtitle: string;
  names: ReadonlyMap<string, string>;
  marks: readonly Mark[];
  code: { code: string; elapsed: number; duration: number } | undefined;
  isLoading: boolean;
  isOver: boolean;
  onHide: () => void;
};

/** The whole screen for the projector: the code as large as the shorter side allows, and who is here. */
export function LiveScreen({ sessionId, title, subtitle, names, marks, code, isLoading, isOver, onHide }: Props) {
  const t = useTranslations("attendance");
  const format = useFormatter();
  const here = marks
    .filter(({ checkedInAt }) => checkedInAt !== null)
    .toSorted((a, b) => b.checkedInAt!.localeCompare(a.checkedInAt!));
  const without = names.size - marks.length;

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
              <CloseButton sessionId={sessionId} remaining={without} />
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
                  {isOver ? t("sessionOver") : isLoading ? null : t("lost")}
                </p>
              )}
            </div>
            <section className="flex min-h-0 w-full flex-1 flex-col gap-3 landscape:h-full">
              <p className="text-lg font-bold tabular-nums">{t("count", { here: here.length, total: names.size })}</p>
              {here.length === 0 ? <p className="text-muted-foreground">{t("waiting")}</p> : null}
              <ul aria-live="polite" className="divide-y landscape:min-h-0 landscape:overflow-y-auto">
                {here.map((mark) => (
                  <li
                    key={mark.studentId}
                    className="flex min-h-12 animate-[check-in_200ms_ease-out] items-center justify-between gap-3 py-1 motion-reduce:animate-none"
                  >
                    <span className="min-w-0 font-medium [overflow-wrap:anywhere]">{names.get(mark.studentId)}</span>
                    <span className="flex shrink-0 items-center gap-3">
                      <span className="text-sm text-muted-foreground tabular-nums">
                        {format.dateTime(new Date(mark.checkedInAt!), TIME)}
                      </span>
                      <StatusBadge status={`attendance.${mark.status}`} />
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
