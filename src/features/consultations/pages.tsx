import { MapPin, Video } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { getFormatter, getTranslations } from "next-intl/server";

import { Avatar } from "@/components/avatar";
import { StatusBadge } from "@/components/status-badge";
import { PageHeader } from "@/features/admin/page-parts";
import { getOwnStudentId, getRecord } from "@/features/records/queries";
import { JoinButton } from "@/features/schedule/join-button";
import { LONG_DAY, TIME } from "@/i18n/formats";
import { byDay, splitSlots } from "@/lib/academic/consultations";
import { atJakarta, jakartaDate } from "@/lib/academic/dates";

import { BookDialog, CancelSlotDialog, GiveBackDialog, NoteDialog, OpenSlotsDialog } from "./dialogs";
import { getConsultations, getFreeSlots, type Consultation } from "./queries";

type Times = { startsAt: string; endsAt: string };

/** "10.00 sampai 10.30", with or without the day. */
function useWhen() {
  const t = useTranslations("consultations");
  const format = useFormatter();
  const time = (moment: string) => format.dateTime(new Date(moment), TIME);
  const span = ({ startsAt, endsAt }: Times) => t("span", { from: time(startsAt), to: time(endsAt) });
  return {
    span,
    full: (slot: Times) => t("when", { day: format.dateTime(new Date(slot.startsAt), LONG_DAY), span: span(slot) }),
  };
}

function Place({ slot }: { slot: Pick<Consultation, "mode" | "room"> }) {
  const t = useTranslations("schedule");
  const Icon = slot.mode === "online" ? Video : MapPin;
  return (
    <span className="flex items-center gap-2 text-sm">
      <Icon aria-hidden className="size-4 shrink-0" />
      {slot.mode === "online" ? t("online") : slot.room}
    </span>
  );
}

/** Booking the dosen wali: the coming meeting, what is still free, and what was talked about before. */
export async function StudentConsultationsPage({ profileId }: { profileId: string }) {
  const t = await getTranslations("consultations");
  const nav = await getTranslations("nav.items");
  const format = await getFormatter();
  const now = new Date();
  const [own, free, studentId] = await Promise.all([getConsultations(), getFreeSlots(), getOwnStudentId(profileId)]);
  const advisor = studentId ? ((await getRecord(studentId))?.student.advisor ?? null) : null;
  const { upcoming, past } = splitSlots(own, now);
  return (
    <div className="flex max-w-220 flex-col gap-10">
      <div className="flex flex-col gap-3">
        <h1 className="text-xl font-bold">{nav("consultations.label")}</h1>
        {advisor ? (
          <div className="flex items-center gap-3">
            <Avatar name={advisor} className="size-11" />
            <p>
              <span className="block text-sm text-muted-foreground">{t("advisor")}</span>
              <span className="font-medium">{advisor}</span>
            </p>
          </div>
        ) : (
          <p>{t("noAdvisor")}</p>
        )}
      </div>
      {upcoming.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold">{t("yours")}</h2>
          <ul className="divide-y rounded-md border bg-surface">
            {upcoming.map((slot) => (
              <OwnBooking key={slot.id} slot={slot} now={now} />
            ))}
          </ul>
        </section>
      ) : null}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{t("free")}</h2>
        <p className="max-w-[70ch] text-muted-foreground">{t(upcoming.length > 0 ? "oneAtATime" : "freeHint")}</p>
        {free.length === 0 ? <p>{t("noFree")}</p> : null}
        {byDay(free).map(({ date, slots }) => (
          <div key={date} className="flex flex-col gap-2">
            <h3 className="font-medium">{format.dateTime(atJakarta(date, "12:00"), LONG_DAY)}</h3>
            <ul className="divide-y rounded-md border bg-surface">
              {slots.map((slot) => (
                <FreeRow key={slot.id} slot={slot} canBook={upcoming.length === 0} />
              ))}
            </ul>
          </div>
        ))}
      </section>
      {past.length > 0 ? <History role="student" slots={past} /> : null}
    </div>
  );
}

function OwnBooking({ slot, now }: { slot: Consultation; now: Date }) {
  const t = useTranslations("consultations");
  const when = useWhen();
  const hasStarted = Date.parse(slot.startsAt) <= now.getTime();
  return (
    <li className="flex flex-col gap-3 p-4">
      <div>
        <p className="font-medium tabular-nums">{when.full(slot)}</p>
        <Place slot={slot} />
      </div>
      <p className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line">{t("topic", { topic: slot.topic! })}</p>
      <div className="flex flex-wrap gap-2 empty:hidden">
        <JoinButton entry={{ ...slot, isCancelled: false }} now={now} isMain />
        {hasStarted ? null : <GiveBackDialog slotId={slot.id} when={when.full(slot)} />}
      </div>
    </li>
  );
}

function FreeRow({ slot, canBook }: { slot: Awaited<ReturnType<typeof getFreeSlots>>[number]; canBook: boolean }) {
  const t = useTranslations("consultations");
  const when = useWhen();
  return (
    <li className="flex min-h-15 items-center justify-between gap-4 px-4 py-2">
      <div className="flex min-w-0 flex-col md:flex-row md:items-center md:gap-6">
        <span className="font-medium tabular-nums">{when.span(slot)}</span>
        <Place slot={slot} />
      </div>
      {slot.isClash ? (
        <p className="max-w-40 text-right text-sm text-muted-foreground md:max-w-none">{t("clash")}</p>
      ) : canBook ? (
        <BookDialog slotId={slot.id} when={when.full(slot)} />
      ) : null}
    </li>
  );
}

/** What a lecturer offers their advisees, with who took it and why. */
export async function LecturerConsultationsPage() {
  const t = await getTranslations("consultations");
  const nav = await getTranslations("nav.items");
  const format = await getFormatter();
  const now = new Date();
  const { upcoming, past } = splitSlots(await getConsultations(), now);
  return (
    <div className="flex max-w-220 flex-col gap-10">
      <div className="flex flex-col gap-2">
        <PageHeader title={nav("consultations.label")}>
          <OpenSlotsDialog today={jakartaDate(now)} />
        </PageHeader>
        <p className="max-w-[70ch] text-muted-foreground">{t("lecturerIntro")}</p>
      </div>
      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-bold">{t("upcoming")}</h2>
        {upcoming.length === 0 ? <p className="text-muted-foreground">{t("noSlots")}</p> : null}
        {byDay(upcoming).map(({ date, slots }) => (
          <div key={date} className="flex flex-col gap-2">
            <h3 className="font-medium">{format.dateTime(atJakarta(date, "12:00"), LONG_DAY)}</h3>
            <ul className="divide-y rounded-md border bg-surface">
              {slots.map((slot) => (
                <LecturerSlot key={slot.id} slot={slot} now={now} />
              ))}
            </ul>
          </div>
        ))}
      </section>
      {past.length > 0 ? <History role="lecturer" slots={past} /> : null}
    </div>
  );
}

function LecturerSlot({ slot, now }: { slot: Consultation; now: Date }) {
  const when = useWhen();
  const hasStarted = Date.parse(slot.startsAt) <= now.getTime();
  return (
    <li className="flex flex-col gap-3 p-4 md:flex-row md:items-start md:justify-between">
      <div className="flex min-w-0 flex-col gap-2 md:flex-row md:gap-6">
        <div className="shrink-0 md:w-44">
          <p className="font-medium tabular-nums">{when.span(slot)}</p>
          <Place slot={slot} />
        </div>
        {slot.isBooked ? (
          <div className="flex min-w-0 gap-3">
            <Avatar name={slot.person!} />
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <p className="font-medium">{slot.person}</p>
              <p className="max-w-[60ch] text-sm whitespace-pre-line text-muted-foreground">{slot.topic}</p>
            </div>
          </div>
        ) : (
          <div>
            <StatusBadge status="consultation.free" />
          </div>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2 empty:hidden">
        {slot.isBooked ? <JoinButton entry={{ ...slot, isCancelled: false }} now={now} /> : null}
        {hasStarted ? (
          <NoteDialog slotId={slot.id} student={slot.person!} note={slot.note} />
        ) : (
          <CancelSlotDialog slotId={slot.id} when={when.full(slot)} student={slot.person} />
        )}
      </div>
    </li>
  );
}

function History({ role, slots }: { role: "student" | "lecturer"; slots: readonly Consultation[] }) {
  const t = useTranslations("consultations");
  const when = useWhen();
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t("history")}</h2>
      <ul className="divide-y rounded-md border bg-surface">
        {slots.map((slot) => (
          <li key={slot.id} className="flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 gap-3">
                <Avatar name={slot.person!} />
                <div className="min-w-0">
                  <p className="font-medium [overflow-wrap:anywhere]">{slot.person}</p>
                  <p className="text-sm text-muted-foreground tabular-nums">{when.full(slot)}</p>
                </div>
              </div>
              {slot.cancelledAt ? <StatusBadge status="consultation.cancelled" /> : null}
            </div>
            <div className="flex max-w-[70ch] flex-col gap-1 [overflow-wrap:anywhere] whitespace-pre-line">
              <p>{t("topic", { topic: slot.topic! })}</p>
              {slot.cancelReason ? <p>{t("cancelled", { reason: slot.cancelReason })}</p> : null}
              {slot.note ? <p>{t("noteFrom", { note: slot.note })}</p> : null}
            </div>
            {role === "lecturer" && !slot.cancelledAt ? (
              <div>
                <NoteDialog slotId={slot.id} student={slot.person!} note={slot.note} />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
