import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { FactList } from "@/components/fact-list";
import { navMetadata, PageHeader } from "@/features/admin/page-parts";
import { ceremonyFacts } from "@/features/graduation/ceremony";
import { CeremonyCheckIn } from "@/features/graduation/ceremony-check-in";
import { CeremonyDialog, DeleteCeremonyDialog } from "@/features/graduation/dialogs";
import { getCeremonies, getSeats } from "@/features/graduation/queries";
import { BackLink } from "@/features/learning/class-frame";
import { jakartaClock, jakartaDate } from "@/lib/academic/dates";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("graduation");

export default async function Page({ params }: { params: Promise<{ ceremonyId: string }> }) {
  await requireRole("admin");
  const { ceremonyId } = await params;
  const ceremony = (await getCeremonies(null)).find(({ id }) => id === ceremonyId);
  if (!ceremony) notFound();
  const t = await getTranslations("graduation.ceremony");
  const graduates = await getSeats(ceremony.id);
  const now = new Date();
  const isOver = now >= new Date(ceremony.endsAt);
  const canDelete = graduates.every(({ checkedInAt }) => checkedInAt === null);
  const starts = new Date(ceremony.startsAt);

  return (
    <div className="flex max-w-220 flex-col gap-8">
      <BackLink href="/admin/graduation?view=ceremony">{t("back")}</BackLink>
      <div className="flex flex-col gap-4">
        <PageHeader title={t("title")}>
          {isOver ? null : (
            <CeremonyDialog
              // A saved change starts the form again with the new values.
              key={JSON.stringify(ceremony)}
              ceremony={{
                id: ceremony.id,
                location: ceremony.location,
                date: jakartaDate(starts),
                startTime: jakartaClock(starts),
                endTime: jakartaClock(new Date(ceremony.endsAt)),
                closesOn: jakartaDate(new Date(Date.parse(ceremony.registrationClosesAt) - 1)),
                quota: ceremony.quota,
              }}
            />
          )}
          {canDelete ? (
            <DeleteCeremonyDialog ceremonyId={ceremony.id} graduates={isOver ? 0 : graduates.length} />
          ) : null}
        </PageHeader>
        <FactList facts={await ceremonyFacts(ceremony)} />
      </div>
      <CeremonyCheckIn
        ceremony={{ id: ceremony.id, startsAt: ceremony.startsAt, endsAt: ceremony.endsAt }}
        location={ceremony.location}
        graduates={graduates}
        now={now.toISOString()}
      />
    </div>
  );
}
