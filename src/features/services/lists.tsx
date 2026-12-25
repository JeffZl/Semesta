import { Download } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";

import { Avatar } from "@/components/avatar";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { useDayTime } from "@/features/learning/moment";
import { localized } from "@/i18n/localized";
import type { Role } from "@/lib/auth/roles";

import { ConfirmDialog, CorrectionDialog, KeepGradeDialog, ReviewDialog, WithdrawDialog } from "./dialogs";
import { waitsFor, type Appeal, type ServiceRequest } from "./queries";

type ViewerRole = Exclude<Role, "parent">;

function Note({ label, children }: { label: string; children: string | null }) {
  if (!children) return null;
  return (
    <div className="max-w-[70ch] text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="[overflow-wrap:anywhere] whitespace-pre-line">{children}</dd>
    </div>
  );
}

function Item({
  student,
  title,
  lines,
  badge,
  children,
  actions,
}: {
  /** Only for people who decide. Students know whose request it is. */
  student: string | null;
  title: string;
  lines: readonly string[];
  badge: React.ReactNode;
  children: React.ReactNode;
  actions: React.ReactNode;
}) {
  return (
    <li className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 gap-3">
          {student ? <Avatar name={student} className="size-11" /> : null}
          <div className="min-w-0">
            <h3 className="font-medium [overflow-wrap:anywhere]">{student ?? title}</h3>
            {student ? <p className="text-sm">{title}</p> : null}
            {lines.map((line) => (
              <p key={line} className="text-sm text-muted-foreground tabular-nums">
                {line}
              </p>
            ))}
          </div>
        </div>
        {badge}
      </div>
      <dl className="flex flex-col gap-2 empty:hidden">{children}</dl>
      <div className="flex flex-wrap gap-2 empty:hidden">{actions}</div>
    </li>
  );
}

export function RequestList({ role, requests }: { role: ViewerRole; requests: readonly ServiceRequest[] }) {
  const t = useTranslations("services");
  const names = useTranslations("semester");
  const locale = useLocale();
  const dayTime = useDayTime();
  const isStudent = role === "student";
  return (
    <ul className="divide-y rounded-md border bg-surface">
      {requests.map((request) => {
        const kind = t(`${request.kind}.name`);
        const semester = names("name", { term: names(`terms.${request.term}`), year: request.year });
        const isOpen = request.status === "advisor" || request.status === "admin";
        return (
          <Item
            key={request.id}
            student={isStudent ? null : request.student}
            title={isStudent ? semester : `${kind}, ${semester}`}
            lines={[
              ...(isStudent ? [] : [`${request.nim}, ${localized(request.program, locale)}`]),
              t("sentAt", { time: dayTime(request.sentAt) }),
            ]}
            badge={<StatusBadge status={`request.${request.status}`} />}
            actions={
              <>
                {request.code ? (
                  <Button asChild variant="outline">
                    <a href={`/api/letters/${request.id}`} download>
                      <Download aria-hidden />
                      {t("download")}
                    </a>
                  </Button>
                ) : null}
                {isStudent && isOpen ? <WithdrawDialog requestId={request.id} name={kind} /> : null}
                {waitsFor(role, request.status)
                  ? [false, true].map((isApproved) => (
                      <ReviewDialog
                        key={String(isApproved)}
                        requestId={request.id}
                        kind={request.kind}
                        student={request.student}
                        isAdmin={role === "admin"}
                        isApproved={isApproved}
                      />
                    ))
                  : null}
              </>
            }
          >
            <Note label={t("recipient")}>
              {request.recipient ? t("address", { name: request.recipient, city: request.recipientCity ?? "" }) : null}
            </Note>
            <Note label={t(`${request.kind}.reason`)}>{request.reason}</Note>
            <Note label={t("advisorNote")}>{request.advisorNote}</Note>
            <Note label={t("adminNote")}>{request.note}</Note>
          </Item>
        );
      })}
    </ul>
  );
}

export function AppealList({ role, appeals }: { role: ViewerRole; appeals: readonly Appeal[] }) {
  const t = useTranslations("services");
  const learning = useTranslations("learning");
  const locale = useLocale();
  const format = useFormatter();
  const dayTime = useDayTime();
  const isStudent = role === "student";
  const book = useTranslations("grades.book");
  return (
    <ul className="divide-y rounded-md border bg-surface">
      {appeals.map((appeal) => {
        const { before, after } = appeal;
        const change = after
          ? t("appeal.change", { before: before.letter, after: after.letter, score: format.number(after.final) })
          : null;
        const isTurn = waitsFor(role, appeal.status);
        const parts = (["assignment", "uts", "uas"] as const).filter((part) => after && before[part] !== after[part]);
        return (
          <Item
            key={appeal.id}
            student={isStudent ? null : appeal.student}
            title={learning("classLine", { code: localized(appeal.course, locale), section: appeal.section })}
            lines={[
              ...(isStudent ? [] : [appeal.nim]),
              t("appeal.grade", { letter: before.letter, score: format.number(before.final) }),
              t("sentAt", { time: dayTime(appeal.sentAt) }),
            ]}
            badge={<StatusBadge status={`appeal.${appeal.status}`} />}
            actions={
              isTurn && role === "lecturer" ? (
                <>
                  <KeepGradeDialog appealId={appeal.id} student={appeal.student} />
                  <CorrectionDialog
                    appealId={appeal.id}
                    student={appeal.student}
                    scores={before}
                    letter={before.letter}
                    weights={appeal.weights}
                    isUasBlocked={appeal.isUasBlocked}
                  />
                </>
              ) : isTurn && change ? (
                [false, true].map((isConfirmed) => (
                  <ConfirmDialog
                    key={String(isConfirmed)}
                    appealId={appeal.id}
                    student={appeal.student}
                    isConfirmed={isConfirmed}
                    change={change}
                  />
                ))
              ) : null
            }
          >
            <Note label={t("appeal.reason")}>{appeal.reason}</Note>
            {after && change ? (
              <div className="text-sm">
                <dt className="text-muted-foreground">
                  {t(appeal.status === "corrected" ? "appeal.corrected" : "appeal.proposal")}
                </dt>
                <dd className="tabular-nums">
                  <span className="font-bold">{change}</span>
                  {parts.map((part) => (
                    <span key={part} className="block">
                      {t("appeal.part", {
                        part: book(part),
                        before: format.number(before[part]),
                        after: format.number(after[part]),
                      })}
                    </span>
                  ))}
                </dd>
              </div>
            ) : null}
            <Note label={t("appeal.lecturerNote")}>{appeal.lecturerNote}</Note>
            <Note label={t("adminNote")}>{appeal.adminNote}</Note>
          </Item>
        );
      })}
    </ul>
  );
}
