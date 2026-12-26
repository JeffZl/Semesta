import { Download } from "lucide-react";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { getMbkms } from "@/features/mbkm/queries";
import { getKrsFeeNotice } from "@/features/payments/bill-parts";
import { FULL_DATE } from "@/i18n/formats";
import { canWait, krsProblems } from "@/lib/academic/krs";
import { isMbkmOpen } from "@/lib/academic/mbkm";

import { ChosenClasses } from "./chosen-classes";
import { KrsEditor } from "./krs-editor";
import { getOwnKrs, isKrsOpen } from "./queries";
import { ReviewNote } from "./review-note";
import { Waitlist } from "./waitlist";

/** The student's own KRS: an editor while it can be changed, and a summary afterwards. */
export async function KrsPage({ profileId }: { profileId: string }) {
  const t = await getTranslations("krs");
  const term = await getTranslations("semester");
  const plan = await getTranslations("plan");
  const format = await getFormatter();
  const data = await getOwnKrs(profileId);
  if (!data) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-xl font-bold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("noSemester")}</p>
      </div>
    );
  }

  const { student, semester, offer, names, results, krs, advisorName, ips, isShort, limit } = data;
  const now = new Date();
  const isOpen = isKrsOpen(semester, now);
  const advisor = advisorName ?? t("advisorFallback");
  const date = (moment: string) => format.dateTime(new Date(moment), FULL_DATE);
  // The period closes at midnight, so the last day is the day before.
  const lastDay = format.dateTime(new Date(Date.parse(semester.krs_closes_at) - 1), FULL_DATE);
  const mbkm = (await getMbkms(student.id)).find((row) => row.semesterId === semester.id && row.status !== "rejected");
  const canEdit =
    !mbkm && isOpen && student.status === "active" && (!krs || krs.status === "draft" || krs.status === "rejected");
  const feeNotice = canEdit ? await getKrsFeeNotice(student.id, semester) : null;
  const chosen = offer.filter(({ id }) => krs?.classIds.includes(id));

  // A submitted KRS cannot be changed, but it can still get a seat from a queue.
  const full =
    isOpen && student.status === "active" && krs?.status === "submitted"
      ? offer.filter(
          (item) =>
            !chosen.includes(item) &&
            (item.place !== null || canWait(krsProblems(item, { attempts: results, chosen, limit, isShort }))),
        )
      : [];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-bold">{t("title")}</h1>
          {krs ? <StatusBadge status={`krs.${krs.status}`} /> : null}
        </div>
        <p className="text-muted-foreground">
          {term("name", { term: term(`terms.${semester.term}`), year: semester.academic_year })}
        </p>
        <p>
          {isOpen
            ? t("openUntil", { date: lastDay })
            : now < new Date(semester.krs_opens_at)
              ? t("opensOn", { date: date(semester.krs_opens_at) })
              : t("closedOn", { date: lastDay })}
        </p>
        {canEdit ? (
          <p className="text-muted-foreground">
            {isShort
              ? t("limitShort", { limit })
              : ips === null
                ? t("limitFirst", { limit })
                : t("limitInfo", {
                    limit,
                    ips: format.number(ips, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                  })}
          </p>
        ) : null}
      </div>

      {krs && krs.status !== "draft" ? (
        <div className="flex flex-col gap-3" role="status">
          <p>{t(`state.${krs.status}`, { advisor })}</p>
          <ReviewNote krs={krs} />
        </div>
      ) : null}

      {mbkm ? (
        <section className="flex flex-col gap-3 rounded-md border bg-surface p-4 md:flex-row md:items-center md:justify-between">
          <p className="max-w-[70ch]">
            {t(isMbkmOpen(mbkm.status) ? "mbkmWaiting" : "mbkmRunning", { place: mbkm.place, sks: mbkm.sks })}
          </p>
          <Button asChild className="self-start md:self-auto">
            <Link href="/student/internship?course=mbkm">{t("openMbkm")}</Link>
          </Button>
        </section>
      ) : null}

      {feeNotice}

      {canEdit ? (
        <Button asChild variant="outline" className="self-start">
          <Link href="/student/plan">{plan("open")}</Link>
        </Button>
      ) : null}

      {student.status !== "active" ? (
        <p>{t("notActive")}</p>
      ) : canEdit ? (
        offer.length > 0 ? (
          <KrsEditor
            offer={offer}
            names={names}
            attempts={results}
            limit={limit}
            isShort={isShort}
            chosenIds={krs?.classIds ?? []}
            advisorName={advisorName}
            isBlocked={feeNotice !== null}
          />
        ) : (
          <p className="text-muted-foreground">{t("noClasses")}</p>
        )
      ) : chosen.length > 0 ? (
        <>
          <ChosenClasses classes={chosen} attempts={results} />
          <Waitlist classes={full} />
          {krs?.status === "approved" ? (
            <div className="flex flex-wrap gap-3">
              <Button asChild variant="outline">
                <Link href="/student/schedule">{t("openSchedule")}</Link>
              </Button>
              <Button asChild variant="outline">
                <a href={`/api/records/${student.id}/krs`} download>
                  <Download aria-hidden />
                  {t("paper.download")}
                </a>
              </Button>
            </div>
          ) : null}
        </>
      ) : mbkm ? null : (
        <p className="text-muted-foreground">{t("emptyClosed")}</p>
      )}
    </div>
  );
}
