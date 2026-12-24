import { ChevronLeft, Download, ScanLine } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { FULL_DATE, TIME } from "@/i18n/formats";
import { canCancelRegistration, eventState, hasCertificate } from "@/lib/academic/events";
import { requireRole } from "@/lib/auth/session";

import { EventFacts } from "./event-facts";
import { getEvent } from "./queries";
import { CancelRegistration, RegisterButton } from "./registration-buttons";

type Props = { role: "student" | "lecturer"; eventId: string };

/** One event for someone who may join: register, check in, and get the certificate afterwards. */
export async function EventPage({ role, eventId }: Props) {
  const profile = await requireRole(role);
  const event = await getEvent(eventId, profile.id);
  if (!event) notFound();
  const t = await getTranslations("events");
  const format = await getFormatter();
  const now = new Date();
  const state = eventState(event, event.own, now);
  const canDownload = hasCertificate(event, event.own, now);
  const scanHref = `${role === "student" ? "/student/scan" : "/lecturer/events/scan"}?event=${event.id}`;
  const hint =
    state === "attended"
      ? t(canDownload ? "hints.certificate" : "hints.attended", {
          time: format.dateTime(new Date(event.own!.checkedInAt!), { ...FULL_DATE, ...TIME }),
        })
      : t(`hints.${state}`);

  return (
    <div className="flex flex-col gap-6">
      <BackLink href={`/${role}/events`} label={t("back")} />
      <EventFacts event={event} badge={<StatusBadge status={`event.${state}`} className="self-start" />}>
        <div className="flex flex-col gap-4">
          <p className="max-w-[70ch]">{hint}</p>
          <div className="flex flex-wrap gap-3 empty:hidden">
            {state === "open" ? <RegisterButton eventId={event.id} /> : null}
            {state === "check_in" ? (
              <Button asChild>
                <Link href={scanHref}>
                  <ScanLine aria-hidden />
                  {t("scan")}
                </Link>
              </Button>
            ) : null}
            {canDownload ? (
              <Button asChild>
                <a href={`/api/certificates/${event.own!.id}`}>
                  <Download aria-hidden />
                  {t("downloadCertificate")}
                </a>
              </Button>
            ) : null}
            {canCancelRegistration(event, event.own, now) ? <CancelRegistration eventId={event.id} /> : null}
          </div>
        </div>
      </EventFacts>
    </div>
  );
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-medium underline-offset-4 hover:underline"
    >
      <ChevronLeft aria-hidden className="size-4" />
      {label}
    </Link>
  );
}
