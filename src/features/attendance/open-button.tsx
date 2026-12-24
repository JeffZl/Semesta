"use client";

import { QrCode } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { openAttendance } from "./actions";
import type { AttendanceError } from "./errors";

type Props = {
  sessionId: string;
  label?: string;
  isMain?: boolean;
  /** The attendance page, when not there yet. */ href?: string;
};

/** Opens attendance and shows the QR code. */
export function OpenButton({ sessionId, label, isMain = true, href }: Props) {
  const t = useTranslations("attendance");
  const errors = useTranslations("errors.attendance");
  const router = useRouter();
  const [error, setError] = useState<AttendanceError>();
  const [isPending, startTransition] = useTransition();

  const open = () =>
    startTransition(async () => {
      const result = await openAttendance(sessionId);
      if (!result.ok) return setError(result.code);
      if (href) router.push(href);
    });

  return (
    <div className="flex flex-col gap-2">
      <Button variant={isMain ? "default" : "outline"} disabled={isPending} onClick={open} className="self-start">
        <QrCode aria-hidden />
        {label ?? t("start")}
      </Button>
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {error ? errors(error) : null}
      </p>
    </div>
  );
}
