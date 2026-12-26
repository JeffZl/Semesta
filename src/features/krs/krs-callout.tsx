import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { getMbkms } from "@/features/mbkm/queries";
import { getActiveSemester } from "@/features/schedule/queries";
import { FULL_DATE } from "@/i18n/formats";

import { getAdvisees, getOwnKrsStatus, isKrsOpen } from "./queries";

/** On Hari Ini: what the student still has to do for KRS, or how many wait for the lecturer. Often nothing. */
export async function KrsCallout({ role, profileId }: { role: "student" | "lecturer"; profileId: string }) {
  const t = await getTranslations("krs");
  const semester = await getActiveSemester();
  if (!semester) return null;

  if (role === "lecturer") {
    const count = (await getAdvisees()).filter(({ status }) => status === "submitted").length;
    if (count === 0) return null;
    return (
      <Callout href="/lecturer/guidance" action={t("home.reviewAction")}>
        {t("review.waiting", { count })}
      </Callout>
    );
  }

  if (!isKrsOpen(semester, new Date())) return null;
  const status = await getOwnKrsStatus(profileId, semester.id);
  if (status === "approved") return null;
  // An MBKM takes the place of the KRS.
  if ((await getMbkms()).some((row) => row.semesterId === semester.id && row.status !== "rejected")) return null;
  const format = await getFormatter();
  const date = format.dateTime(new Date(Date.parse(semester.krs_closes_at) - 1), FULL_DATE);
  return (
    <Callout href="/student/krs" action={t(status === "submitted" ? "home.seeAction" : "home.fillAction")}>
      {status === "submitted" || status === "rejected" ? t(`home.${status}`, { date }) : t("home.fill", { date })}
    </Callout>
  );
}

function Callout({ href, action, children }: { href: string; action: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-md border bg-surface p-4 md:flex-row md:items-center md:justify-between">
      <p>{children}</p>
      <Button asChild className="self-start md:self-auto">
        <Link href={href}>{action}</Link>
      </Button>
    </section>
  );
}
