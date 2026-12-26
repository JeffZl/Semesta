import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { StatusBadge } from "@/components/status-badge";
import { TabLinks } from "@/components/tab-links";
import { Button } from "@/components/ui/button";
import { getMyClasses } from "@/features/learning/queries";
import { getAssistedClasses } from "@/features/schedule/queries";
import { openingBlock } from "@/lib/academic/assistants";
import type { Role } from "@/lib/auth/roles";

import { ApplyDialog, ClassVacancyDialog, DeleteVacancyDialog, UnitVacancyDialog, WithdrawDialog } from "./dialogs";
import { toAssistantError } from "./errors";
import {
  ApplicantItem,
  createPostName,
  HoursList,
  HoursSection,
  ItemList,
  OpeningItem,
  OwnApplication,
  toFields,
} from "./parts";
import { canDecide, getHours, getOpenings, getPositions, type Position } from "./queries";

type View = string | string[] | undefined;
const STUDENT_VIEWS = ["vacancies", "applications", "hours"] as const;
const DECIDER_VIEWS = ["applications", "vacancies", "hours"] as const;

/** Asisten for a student: what is open, what became of the own applications, and the hours. */
export async function StudentAssistants({ view: asked }: { view: View }) {
  const t = await getTranslations("assistants");
  const nav = await getTranslations("nav.items");
  const view = STUDENT_VIEWS.find((value) => value === asked) ?? "vacancies";
  return (
    <div className="flex max-w-220 flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-bold">{nav("assistants.label")}</h1>
        <p className="max-w-[70ch] text-muted-foreground">{t("intro")}</p>
      </div>
      <TabLinks
        label={t("views.label")}
        current={view}
        options={STUDENT_VIEWS.map((value) => ({
          value,
          label: t(value === "applications" ? "views.own" : `views.${value}`),
          href: `/student/assistants?view=${value}`,
        }))}
      />
      <AssistedClass />
      {view === "vacancies" ? <OpenVacancies /> : view === "applications" ? <OwnApplications /> : <OwnHours />}
    </div>
  );
}

/** The way to the class that this student helps now. */
async function AssistedClass() {
  const classIds = await getAssistedClasses();
  const position = (await getPositions()).find(
    ({ post, state }) => state === "running" && post.classId !== null && classIds.includes(post.classId),
  );
  if (!position) return null;
  const t = await getTranslations("assistants");
  const name = (await createPostName())(position.post);
  return (
    <section className="flex flex-col gap-3 rounded-md border bg-surface p-4 md:flex-row md:items-center md:justify-between">
      <div className="min-w-0">
        <h2 className="font-bold">{t("assisting", { name })}</h2>
        <p className="max-w-[70ch] text-muted-foreground">{t("assistingHint")}</p>
      </div>
      <Button asChild className="self-start md:self-auto">
        <Link href={`/student/assistants/${position.post.classId}`}>{t("openClass")}</Link>
      </Button>
    </section>
  );
}

async function OpenVacancies() {
  const t = await getTranslations("assistants");
  const errors = await getTranslations("errors.assistants");
  const [openings, positions, postName] = await Promise.all([getOpenings(), getPositions(), createPostName()]);
  const now = new Date();
  const own = new Map(positions.map((position) => [position.vacancyId, position]));
  // What can still be applied for comes first.
  const rows = openings
    .map((opening) => ({ opening, block: openingBlock(opening, now), own: own.get(opening.id) }))
    .toSorted((a, b) => Number(a.block !== null) - Number(b.block !== null));
  // This one holds for every vacancy, so it is said once.
  const general = (["not_active", "has_position"] as const).find((code) =>
    rows.some(({ opening }) => opening.problem === code),
  );
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t("views.vacancies")}</h2>
      <p className="max-w-[70ch]">{general ? errors(general) : t("apply.rules")}</p>
      {rows.length === 0 ? (
        <p className="max-w-[70ch] text-muted-foreground">{t("noVacancies")}</p>
      ) : (
        <ItemList>
          {rows.map(({ opening, block, own: position }) => (
            <OpeningItem key={opening.id} opening={opening}>
              {position ? (
                <div>
                  <StatusBadge status={`assistant.${position.state}`} />
                </div>
              ) : block === null ? (
                <div>
                  <ApplyDialog id={opening.id} name={postName(opening.post)} />
                </div>
              ) : block === general ? null : (
                <p className="max-w-[70ch]">{errors(toAssistantError(block))}</p>
              )}
            </OpeningItem>
          ))}
        </ItemList>
      )}
    </section>
  );
}

async function OwnApplications() {
  const t = await getTranslations("assistants");
  const [positions, postName] = await Promise.all([getPositions(), createPostName()]);
  if (positions.length === 0) return <p className="max-w-[70ch] text-muted-foreground">{t("noApplications")}</p>;
  return (
    <ItemList>
      {positions.map((position) => (
        <OwnApplication key={position.id} position={position}>
          {position.state === "submitted" || position.state === "chosen" ? (
            <WithdrawDialog id={position.id} name={postName(position.post)} />
          ) : null}
        </OwnApplication>
      ))}
    </ItemList>
  );
}

async function OwnHours() {
  const t = await getTranslations("assistants.hours");
  const [positions, entries] = await Promise.all([getPositions(), getHours()]);
  const rows = positions
    .map((position) => ({ position, entries: entries.filter(({ applicationId }) => applicationId === position.id) }))
    .filter((row) => row.position.state === "running" || row.entries.length > 0);
  if (rows.length === 0) return <p className="max-w-[70ch] text-muted-foreground">{t("noPosition")}</p>;
  return (
    <div className="flex flex-col gap-8">
      {rows.map((row) => (
        <HoursSection key={row.position.id} role="student" {...row} />
      ))}
    </div>
  );
}

type DeciderRole = Extract<Role, "lecturer" | "admin">;

/** Asisten for those who decide: applications first, then the vacancies, then the hours. */
export async function DeciderAssistants({ role, profileId, view: asked }: DeciderProps) {
  const t = await getTranslations("assistants");
  const nav = await getTranslations("nav.items");
  const view = DECIDER_VIEWS.find((value) => value === asked) ?? "applications";
  const waiting = await countTasks(role);
  return (
    <div className="flex max-w-220 flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-bold">{nav("assistants.label")}</h1>
        <p className="max-w-[70ch] text-muted-foreground">{t(`intros.${role}`)}</p>
      </div>
      <TabLinks
        label={t("views.label")}
        current={view}
        options={DECIDER_VIEWS.map((value) => {
          const count = value === "vacancies" ? 0 : waiting[value];
          const label = t(`views.${value}`);
          return {
            value,
            label: count > 0 ? t("views.waiting", { name: label, count }) : label,
            href: `/${role}/assistants?view=${value}`,
          };
        })}
      />
      {view === "applications" ? (
        <Applications role={role} />
      ) : view === "vacancies" ? (
        <Vacancies role={role} profileId={profileId} />
      ) : (
        <HoursList role={role} />
      )}
    </div>
  );
}
type DeciderProps = { role: DeciderRole; profileId: string; view: View };

async function countTasks(role: DeciderRole): Promise<{ applications: number; hours: number }> {
  const positions = await getPositions();
  return {
    applications: positions.filter((position) => canDecide(role, position)).length,
    hours: positions.filter(({ canManage, pendingEntries }) => canManage && pendingEntries > 0).length,
  };
}

async function Applications({ role }: { role: DeciderRole }) {
  const t = await getTranslations("assistants.groups");
  const positions = await getPositions();
  const waiting = positions.filter((position) => canDecide(role, position));
  const others = positions.filter((position) => !waiting.includes(position));
  const isOpen = ({ state }: Position) => state === "submitted" || state === "chosen";
  const groups = [
    { key: "waiting", rows: waiting },
    { key: "running", rows: others.filter(({ state }) => state === "running") },
    // For a lecturer these wait for the admin, and for an admin they wait for the lecturer.
    { key: role === "lecturer" ? "withAdmin" : "withLecturer", rows: others.filter(isOpen) },
    { key: "over", rows: others.filter((position) => !isOpen(position) && position.state !== "running") },
  ] as const;
  return (
    <div className="flex flex-col gap-8">
      {groups.map(({ key, rows }) =>
        rows.length === 0 && key !== "waiting" ? null : (
          <section key={key} className="flex flex-col gap-3">
            <h2 className="text-lg font-bold">{t(key)}</h2>
            {rows.length === 0 ? (
              <p className="text-muted-foreground">{t("nothing")}</p>
            ) : (
              <ItemList>
                {rows.map((position) => (
                  <ApplicantItem key={position.id} role={role} position={position} />
                ))}
              </ItemList>
            )}
          </section>
        ),
      )}
    </div>
  );
}

/** Lecturers manage those of their classes, and admins those of the units. Admins read the others. */
async function Vacancies({ role, profileId }: { role: DeciderRole; profileId: string }) {
  const t = await getTranslations("assistants");
  const [openings, postName] = await Promise.all([getOpenings(), createPostName()]);
  const taken = new Set(openings.map(({ post }) => post.classId));
  const classes =
    role === "lecturer"
      ? (await getMyClasses("lecturer", profileId))
          .filter(({ id, kind }) => kind === "regular" && !taken.has(id))
          .map(({ id, name, section }) => ({ id, label: postName({ classId: id, course: name, section }) }))
      : [];
  return (
    <div className="flex flex-col gap-4">
      {role === "admin" ? (
        <div>
          <UnitVacancyDialog />
        </div>
      ) : classes.length > 0 ? (
        <div>
          <ClassVacancyDialog classes={classes} />
        </div>
      ) : null}
      {openings.length === 0 ? (
        <p className="max-w-[70ch] text-muted-foreground">{t(`noVacanciesFor.${role}`)}</p>
      ) : (
        <ItemList>
          {openings.map((opening) => {
            const { id, post, applicants } = opening;
            const name = postName(post);
            const isOwn = role === "lecturer" || post.classId === null;
            return (
              <OpeningItem key={id} opening={opening}>
                <p className="tabular-nums">{t("applicants", { count: applicants ?? 0 })}</p>
                {isOwn ? (
                  <div className="flex flex-wrap gap-2">
                    {post.classId === null ? (
                      <UnitVacancyDialog vacancy={toFields(opening)} />
                    ) : (
                      <ClassVacancyDialog
                        classes={[{ id: post.classId, label: name }]}
                        vacancy={toFields(opening)}
                        name={name}
                      />
                    )}
                    {applicants === 0 ? <DeleteVacancyDialog id={id} name={name} /> : null}
                  </div>
                ) : null}
              </OpeningItem>
            );
          })}
        </ItemList>
      )}
    </div>
  );
}

/** On the home pages of lecturers and admins. Often nothing. */
export async function AssistantTasksCallout({ role }: { role: DeciderRole }) {
  const { applications, hours } = await countTasks(role);
  if (applications + hours === 0) return null;
  const t = await getTranslations("assistants.home");
  return (
    <section className="flex flex-col gap-3 rounded-md border bg-surface p-4 md:flex-row md:items-center md:justify-between">
      <p>{applications > 0 ? t("applications", { count: applications }) : t("hours", { count: hours })}</p>
      <Button asChild className="self-start md:self-auto">
        <Link href={`/${role}/assistants?view=${applications > 0 ? "applications" : "hours"}`}>{t("open")}</Link>
      </Button>
    </section>
  );
}
