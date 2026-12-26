import { FileText } from "lucide-react";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { Avatar } from "@/components/avatar";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { ShareBar } from "@/features/analytics/bars";
import { FULL_DATE } from "@/i18n/formats";
import { createPostName } from "@/features/assistants/parts";
import { getFinishedPositions } from "@/features/assistants/queries";
import { ASSISTANT_POINTS } from "@/lib/academic/assistants";
import { atJakarta } from "@/lib/academic/dates";
import { ORIENTATION_POINTS } from "@/lib/academic/first-year";
import { ACTIVITY_KINDS, ACTIVITY_POINTS, EVENT_POINTS, GRADUATION_POINTS } from "@/lib/academic/graduation";

import { ActivityDialog, ReviewActivityDialogs, WithdrawActivityDialog } from "./dialogs";
import { attendedEvents, getOrientationYear, getWaitingClaims, type ActivityClaim } from "./queries";

type Viewer = "student" | "lecturer" | "admin";
type Props = {
  studentId: string;
  viewer: Viewer;
  points: number;
  claims: readonly ActivityClaim[];
  /** After the yudisium nothing can be added. */
  isGraduated: boolean;
};

/** Poin Aktivitas: the total, where it comes from, and every proof. */
export async function Points({ studentId, viewer, points, claims, isGraduated }: Props) {
  const t = await getTranslations("graduation.points");
  const isOwn = viewer === "student";
  const fromOrientation = (await getOrientationYear(studentId)) === null ? 0 : ORIENTATION_POINTS;
  const positions = await getFinishedPositions(studentId);
  const postName = await createPostName();
  const others = fromOrientation + positions.length * ASSISTANT_POINTS;
  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{t("title")}</h2>
        <p className="flex flex-wrap items-center gap-4">
          <span className="text-lg font-bold tabular-nums">{t("total", { points, need: GRADUATION_POINTS })}</span>
          <ShareBar share={points / GRADUATION_POINTS} />
        </p>
        <p className="tabular-nums">
          {t("events", { count: attendedEvents(points - others, claims), points: EVENT_POINTS })}
          {fromOrientation ? <span className="block">{t("orientationDone", { points: fromOrientation })}</span> : null}
          {positions.map(({ id, post }) => (
            <span key={id} className="block">
              {t("assistantDone", { name: postName(post), points: ASSISTANT_POINTS })}
            </span>
          ))}
        </p>
        {isOwn ? <p className="max-w-[70ch] text-muted-foreground">{t("intro")}</p> : null}
        {isOwn && !isGraduated ? (
          <div className="flex flex-wrap gap-3">
            <ActivityDialog studentId={studentId} />
            <Button asChild variant="outline">
              <Link href="/student/events">{t("seeEvents")}</Link>
            </Button>
          </div>
        ) : null}
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{t("proofs")}</h2>
        {claims.length === 0 ? (
          <p className="max-w-[70ch] text-muted-foreground">{t(isOwn ? "noneOwn" : "none")}</p>
        ) : (
          <ClaimList viewer={viewer} claims={claims.map((claim) => ({ ...claim, student: null }))} />
        )}
      </section>
      {isOwn && !isGraduated ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold">{t("worth")}</h2>
          <dl className="max-w-120 divide-y rounded-md border bg-surface">
            <div className="flex min-h-11 items-center justify-between gap-4 px-4">
              <dt>{t("event")}</dt>
              <dd className="font-bold tabular-nums">{EVENT_POINTS}</dd>
            </div>
            <div className="flex min-h-11 items-center justify-between gap-4 px-4">
              <dt>{t("orientation")}</dt>
              <dd className="font-bold tabular-nums">{ORIENTATION_POINTS}</dd>
            </div>
            <div className="flex min-h-11 items-center justify-between gap-4 px-4">
              <dt>{t("assistant")}</dt>
              <dd className="font-bold tabular-nums">{ASSISTANT_POINTS}</dd>
            </div>
            {ACTIVITY_KINDS.map((kind) => (
              <div key={kind} className="flex min-h-11 items-center justify-between gap-4 px-4">
                <dt>{t(`kinds.${kind}`)}</dt>
                <dd className="font-bold tabular-nums">{ACTIVITY_POINTS[kind]}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
    </div>
  );
}

type ListProps = {
  viewer: Viewer;
  /** With a name where the list has proofs of several students. */
  claims: readonly (ActivityClaim & { student: string | null })[];
};

async function ClaimList({ viewer, claims }: ListProps) {
  const t = await getTranslations("graduation.points");
  const format = await getFormatter();
  return (
    <ul className="divide-y rounded-md border bg-surface">
      {claims.map((claim) => (
        <li key={claim.id} className="flex flex-col gap-3 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 gap-3">
              {claim.student ? <Avatar name={claim.student} className="size-11" /> : null}
              <div className="min-w-0">
                <h3 className="font-medium [overflow-wrap:anywhere]">{claim.title}</h3>
                {claim.student ? <p>{claim.student}</p> : null}
                <p className="text-sm text-muted-foreground tabular-nums">
                  {t("line", {
                    kind: t(`kinds.${claim.kind}`),
                    points: claim.points,
                    date: format.dateTime(atJakarta(claim.heldOn, "12:00"), FULL_DATE),
                  })}
                </p>
              </div>
            </div>
            <StatusBadge status={`activity.${claim.status}`} />
          </div>
          {claim.note ? (
            <p className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line">
              {t("rejectedBecause", { note: claim.note })}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <a
                href={`/api/files/activity/${claim.id}`}
                target="_blank"
                rel="noreferrer"
                aria-label={t("openProofOne", { title: claim.title })}
              >
                <FileText aria-hidden />
                {t("openProof")}
              </a>
            </Button>
            {claim.status === "pending" && viewer === "lecturer" ? (
              <ReviewActivityDialogs claimId={claim.id} title={claim.title} points={claim.points} />
            ) : null}
            {claim.status === "pending" && viewer === "student" ? (
              <WithdrawActivityDialog claimId={claim.id} title={claim.title} />
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** On Mahasiswa Wali: every proof that waits for this dosen wali. Often nothing. */
export async function WaitingClaims() {
  const claims = await getWaitingClaims();
  if (claims.length === 0) return null;
  const t = await getTranslations("graduation.points");
  return (
    <section id="points" className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t("waiting")}</h2>
      <p className="max-w-[70ch] text-muted-foreground">{t("waitingHint")}</p>
      <ClaimList viewer="lecturer" claims={claims} />
    </section>
  );
}
