import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/status-badge";
import { TabLinks } from "@/components/tab-links";
import { BackLink } from "@/features/learning/class-frame";
import { getRecord } from "@/features/records/queries";
import { FULL_DATE } from "@/i18n/formats";

import { Ceremonies } from "./ceremony";
import { ClearanceDialogs, DecideDialogs } from "./dialogs";
import { Points } from "./points";
import { GraduationProgress } from "./progress";
import {
  getCeremonies,
  getClaims,
  getClearances,
  getGraduation,
  getPeriod,
  getRegistration,
  type Clearance,
  type Progress,
} from "./queries";
import { Yudisium } from "./yudisium";

/** Parents see the requirements and the result. The dosen wali and admins also see the proofs. */
const VIEWS = {
  student: ["progress", "points", "yudisium", "ceremony"],
  parent: ["progress"],
  lecturer: ["progress", "points"],
  admin: ["progress", "points"],
} as const;
type Viewer = keyof typeof VIEWS;
type View = (typeof VIEWS)["student"][number];

type Props = {
  studentId: string;
  viewer: Viewer;
  /** The address of this page, without a view. */
  path: string;
  /** For advisors and admins: where they came from. */
  backHref?: string;
  /** For parents: which child this is. */
  picker?: React.ReactNode;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** Kelulusan of one student: requirements, activity points, yudisium, and wisuda. */
export async function GraduationPage({ studentId, viewer, path, backHref, picker, searchParams }: Props) {
  const [progress, params] = await Promise.all([getGraduation(studentId), searchParams]);
  if (!progress) notFound();
  const t = await getTranslations("graduation");
  const nav = await getTranslations("nav.items");
  const now = new Date();
  const views: readonly View[] = VIEWS[viewer];
  const view = views.find((value) => value === params.view) ?? "progress";
  const isGraduated = progress.status === "graduated";
  const name = backHref ? (await getRecord(studentId))?.student.name : undefined;

  return (
    <div className="flex max-w-220 flex-col gap-6">
      {backHref ? <BackLink href={backHref}>{t("back")}</BackLink> : null}
      {picker}
      <h1 className="text-xl font-bold">{name ? t("ofStudent", { name }) : nav("graduation.label")}</h1>
      {views.length > 1 ? (
        <TabLinks
          label={t("views.label")}
          current={view}
          options={views.map((value) => ({ value, label: t(`views.${value}`), href: `${path}?view=${value}` }))}
        />
      ) : null}
      {view === "progress" ? (
        <>
          {isGraduated && viewer !== "student" ? <GraduatedNote progress={progress} /> : null}
          {viewer === "admin" ? <Decision studentId={studentId} name={name ?? ""} progress={progress} /> : null}
          <ProgressView studentId={studentId} viewer={viewer} progress={progress} />
        </>
      ) : view === "points" && viewer !== "parent" ? (
        <Points
          studentId={studentId}
          viewer={viewer}
          points={progress.facts.points}
          claims={await getClaims(studentId)}
          isGraduated={isGraduated}
        />
      ) : view === "yudisium" ? (
        <Yudisium
          studentId={studentId}
          progress={progress}
          registration={await getRegistration(studentId)}
          period={await getPeriod()}
          now={now}
        />
      ) : (
        <Ceremonies ceremonies={await getCeremonies(studentId)} isGraduated={isGraduated} now={now} />
      )}
    </div>
  );
}

type PartProps = { studentId: string; viewer: Viewer; progress: Progress };

async function ProgressView({ studentId, viewer, progress }: PartProps) {
  const clearances = await getClearances(studentId);
  return (
    <>
      <GraduationProgress progress={progress} clearances={clearances} />
      {viewer === "admin" && progress.status === "active" ? (
        <ClearanceForm studentId={studentId} clearances={clearances} />
      ) : null}
    </>
  );
}

/** For parents, the dosen wali, and admins: when, and with which predikat. */
async function GraduatedNote({ progress }: { progress: Progress }) {
  if (!progress.graduatedAt) return null;
  const t = await getTranslations("graduation");
  const format = await getFormatter();
  return (
    <p className="max-w-[70ch] font-medium">
      {t("graduatedOn", {
        date: format.dateTime(new Date(progress.graduatedAt), FULL_DATE),
        predicate: progress.predicate ? t(`predicate.${progress.predicate}`) : t("predicate.none"),
      })}
    </p>
  );
}

/** The registration that waits for an admin. */
async function Decision({ studentId, name, progress }: { studentId: string; name: string; progress: Progress }) {
  const registration = await getRegistration(studentId);
  if (registration?.status !== "submitted") return null;
  const t = await getTranslations("graduation.decide");
  const predicates = await getTranslations("graduation.predicate");
  const format = await getFormatter();
  return (
    <section className="flex flex-col gap-3 rounded-md border bg-surface p-4 md:p-6">
      <h2 className="text-lg font-bold">{t("title")}</h2>
      <p className="max-w-[70ch]">
        {t("sent", {
          date: format.dateTime(new Date(registration.sentAt), FULL_DATE),
          predicate: progress.predicate ? predicates(progress.predicate) : predicates("none"),
        })}
      </p>
      {progress.isReady ? null : <p className="max-w-[70ch] text-absent">{t("notReady")}</p>}
      <div className="flex flex-wrap gap-3">
        <DecideDialogs registrationId={registration.id} student={name} isReady={progress.isReady} />
      </div>
    </section>
  );
}

/** What only the library and the lab know. An admin writes it down for them. */
async function ClearanceForm({ studentId, clearances }: { studentId: string; clearances: readonly Clearance[] }) {
  const t = await getTranslations("graduation.clearance");
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t("title")}</h2>
      <p className="max-w-[70ch] text-muted-foreground">{t("hint")}</p>
      <ul className="divide-y rounded-md border bg-surface">
        {(["library", "lab"] as const).map((kind) => {
          const row = clearances.find((item) => item.kind === kind);
          return (
            <li key={kind} className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
              <div className="flex min-w-0 flex-wrap items-center gap-3">
                <h3 className="font-medium">{t(kind)}</h3>
                <StatusBadge status={`clearance.${row ? (row.isCleared ? "cleared" : "blocked") : "unchecked"}`} />
              </div>
              <div className="flex flex-wrap gap-2">
                <ClearanceDialogs studentId={studentId} kind={kind} isCleared={row?.isCleared ?? null} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
