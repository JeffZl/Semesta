"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { QrDisplay } from "@/features/attendance/qr-display";

type Shown = { address: string; endsIn: number; duration: number };
const RETRY_MS = 3000;

/** The code is only asked for while it is on the screen, and a new one comes every minute. */
export function CardQr() {
  const t = useTranslations("card");
  const form = useTranslations("learning.form");
  const [isOpen, setIsOpen] = useState(false);
  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">{t("showCode")}</Button>
      </DialogTrigger>
      <DialogContent closeLabel={form("close")}>
        <DialogTitle>{t("codeTitle")}</DialogTitle>
        <p className="max-w-[70ch] text-muted-foreground">{t("codeHint")}</p>
        {isOpen ? <LiveCode /> : null}
      </DialogContent>
    </Dialog>
  );
}

function LiveCode() {
  const t = useTranslations("card");
  const [shown, setShown] = useState<Shown>();
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let isStopped = false;
    const load = async () => {
      let wait = RETRY_MS;
      try {
        const response = await fetch("/api/card", { cache: "no-store" });
        if (!response.ok) throw new Error();
        const next = (await response.json()) as Shown;
        if (isStopped) return;
        setShown(next);
        setHasFailed(false);
        wait = next.endsIn + 50;
      } catch {
        if (isStopped) return;
        // Offline. An old code would only confuse, so it goes away.
        setShown(undefined);
        setHasFailed(true);
      }
      timer = setTimeout(load, wait);
    };
    void load();
    return () => {
      isStopped = true;
      clearTimeout(timer);
    };
  }, []);

  return (
    <div className="mx-auto w-full max-w-80">
      {shown ? (
        <QrDisplay
          code={shown.address}
          label={t("codeLabel")}
          elapsed={shown.duration - shown.endsIn}
          duration={shown.duration}
        />
      ) : (
        <div className="flex aspect-square items-center justify-center rounded-md border p-6 text-center">
          <p role="status">{t(hasFailed ? "codeFailed" : "codeLoading")}</p>
        </div>
      )}
    </div>
  );
}
