import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { FactList } from "@/components/fact-list";
import { navMetadata, PageHeader } from "@/features/admin/page-parts";
import { DayCheckIn } from "@/features/first-year/day-check-in";
import { DayDialog, DeleteDayDialog } from "@/features/first-year/dialogs";
import { dayFacts } from "@/features/first-year/orientation";
import { getDays, getPeopleOfDay } from "@/features/first-year/queries";
import { BackLink } from "@/features/learning/class-frame";
import { jakartaClock, jakartaDate } from "@/lib/academic/dates";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("firstYear");

export default async function Page({ params }: { params: Promise<{ dayId: string }> }) {
  await requireRole("admin");
  const { dayId } = await params;
  const day = (await getDays()).find(({ id }) => id === dayId);
  if (!day) notFound();
  const t = await getTranslations("firstYear.day");
  const people = await getPeopleOfDay(day.id);
  const now = new Date();
  const starts = new Date(day.startsAt);
  return (
    <div className="flex max-w-220 flex-col gap-8">
      <BackLink href="/admin/first-year?view=orientation">{t("back")}</BackLink>
      <div className="flex flex-col gap-4">
        <PageHeader title={day.title}>
          {now < new Date(day.endsAt) ? (
            <DayDialog
              // A saved change starts the form again with the new values.
              key={JSON.stringify(day)}
              day={{
                id: day.id,
                title: day.title,
                date: jakartaDate(starts),
                startTime: jakartaClock(starts),
                endTime: jakartaClock(new Date(day.endsAt)),
                location: day.location,
                bring: day.bring,
                wear: day.wear,
              }}
            />
          ) : null}
          {people.every(({ checkedInAt }) => checkedInAt === null) ? <DeleteDayDialog dayId={day.id} /> : null}
        </PageHeader>
        <FactList facts={await dayFacts(day)} />
      </div>
      <DayCheckIn
        day={{ id: day.id, title: day.title, startsAt: day.startsAt, endsAt: day.endsAt }}
        location={day.location}
        people={people}
        now={now.toISOString()}
      />
    </div>
  );
}
