import { getTranslations } from "next-intl/server";

import { TabLinks } from "@/components/tab-links";
import { requireRole } from "@/lib/auth/session";

import { EventList } from "./event-list";
import { getEvents } from "./queries";

const VIEWS = ["upcoming", "mine", "past"] as const;
type Props = { role: "student" | "lecturer"; view: string | string[] | undefined };

/** Acara for students and lecturers: what is coming, where they have a place, and what is over. */
export async function EventsPage({ role, view: asked }: Props) {
  const profile = await requireRole(role);
  const t = await getTranslations("events");
  const nav = await getTranslations("nav.items");
  const view = VIEWS.find((value) => value === asked) ?? "upcoming";
  const now = new Date();
  const events = await getEvents(profile.id);
  const isOver = (event: { endsAt: string }) => new Date(event.endsAt) <= now;
  const shown =
    view === "past"
      ? events.filter(isOver).toReversed()
      : events.filter((event) => !isOver(event) && (view === "upcoming" || event.own));

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">{nav("events.label")}</h1>
      <TabLinks
        label={t("views.label")}
        current={view}
        options={VIEWS.map((value) => ({
          value,
          label: t(`views.${value}`),
          href: value === "upcoming" ? `/${role}/events` : `/${role}/events?view=${value}`,
        }))}
      />
      {shown.length > 0 ? (
        <EventList events={shown} role={role} now={now} />
      ) : (
        <p className="max-w-[70ch] py-4 text-muted-foreground">{t(`empty.${view}`)}</p>
      )}
    </div>
  );
}
