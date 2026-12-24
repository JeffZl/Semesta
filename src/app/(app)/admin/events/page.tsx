import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { DataTable } from "@/components/data-table";
import { TabLinks } from "@/components/tab-links";
import { navMetadata, PageHeader, type Search } from "@/features/admin/page-parts";
import { EventDialog } from "@/features/events/event-dialog";
import { EventWhen } from "@/features/events/event-when";
import { getEvents } from "@/features/events/queries";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("events");

const VIEWS = ["upcoming", "past"] as const;

export default async function Page({ searchParams }: { searchParams: Search }) {
  const profile = await requireRole("admin");
  const t = await getTranslations("events");
  const nav = await getTranslations("nav.items");
  const { view: asked } = await searchParams;
  const view = VIEWS.find((value) => value === asked) ?? "upcoming";
  const now = new Date();
  const events = (await getEvents(profile.id)).filter(({ endsAt }) => new Date(endsAt) <= now === (view === "past"));

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={nav("events.label")}>
        <EventDialog profileId={profile.id} />
      </PageHeader>
      <TabLinks
        label={t("views.label")}
        current={view}
        options={VIEWS.map((value) => ({ value, label: t(`views.${value}`), href: `/admin/events?view=${value}` }))}
      />
      {events.length === 0 ? (
        <p className="max-w-[70ch] py-4 text-muted-foreground">{t(`empty.${view}`)}</p>
      ) : (
        <DataTable
          label={nav("events.label")}
          rows={view === "past" ? events.toReversed() : events}
          rowKey={({ id }) => id}
          columns={[
            {
              key: "title",
              label: t("form.title"),
              isTitle: true,
              cell: (event) => (
                <Link
                  href={`/admin/events/${event.id}`}
                  className="inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline"
                >
                  {event.title}
                </Link>
              ),
            },
            { key: "kind", label: t("form.kind"), isExtra: true, cell: (event) => t(`kinds.${event.kind}`) },
            { key: "date", label: t("facts.date"), cell: (event) => <EventWhen event={event} /> },
            { key: "location", label: t("facts.location"), isExtra: true, cell: ({ location }) => location },
            {
              key: "seats",
              label: t("facts.seats"),
              isNumber: true,
              cell: ({ taken, quota }) => t("seatsShort", { taken, quota }),
            },
          ]}
        />
      )}
    </div>
  );
}
