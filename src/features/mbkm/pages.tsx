import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { TabLinks } from "@/components/tab-links";
import { Button } from "@/components/ui/button";
import { isMbkmOpen } from "@/lib/academic/mbkm";

import { MbkmCard } from "./card";
import { GradeDialog, MbkmForm, ReviewDialog, WithdrawDialog } from "./dialogs";
import { getMbkmOptions, getMbkms, getSupervisors, mbkmTask, type Mbkm } from "./queries";

/** For the student: the latest one with what happens next, and the form when there is a chance to apply. */
export async function StudentMbkm({ studentId }: { studentId: string }) {
  const t = await getTranslations("mbkm");
  const [mbkms, options] = await Promise.all([getMbkms(studentId), getMbkmOptions(studentId)]);
  const steps = ["apply", "advisor", "admin", "grades"] as const;
  return (
    <div className="flex flex-col gap-8">
      {mbkms.map((mbkm) => (
        <MbkmCard key={mbkm.id} mbkm={mbkm} isOwn isOpen>
          {isMbkmOpen(mbkm.status) ? <WithdrawDialog mbkmId={mbkm.id} /> : null}
        </MbkmCard>
      ))}
      {options.block === "has_mbkm" ? null : (
        <section className="flex flex-col gap-4">
          <h2 className="text-lg font-bold">{t("apply.title")}</h2>
          <p className="max-w-[70ch]">{t("apply.intro")}</p>
          <ol className="max-w-[70ch] list-decimal pl-5">
            {steps.map((step) => (
              <li key={step} className="py-1">
                {t(`apply.steps.${step}`)}
              </li>
            ))}
          </ol>
          {options.block !== null ? (
            <Block code={options.block} />
          ) : options.courses.length === 0 ? (
            <p className="max-w-[70ch] rounded-md border bg-surface p-4">{t("apply.noCourses")}</p>
          ) : (
            <MbkmForm courses={options.courses} />
          )}
        </section>
      )}
    </div>
  );
}

/** Why there is no form, with the page that helps. */
async function Block({ code }: { code: Exclude<Awaited<ReturnType<typeof getMbkmOptions>>["block"], null> }) {
  const t = await getTranslations("mbkm.apply");
  const errors = await getTranslations("errors.mbkm");
  const isBill = code === "bill_overdue" || code === "registration_unpaid";
  return (
    <div className="flex flex-col gap-3 rounded-md border bg-surface p-4 md:flex-row md:items-center md:justify-between">
      <p className="max-w-[70ch]">{errors(code)}</p>
      {isBill ? (
        <Button asChild className="self-start md:self-auto">
          <Link href="/student/payments">{t("openPayments")}</Link>
        </Button>
      ) : null}
    </div>
  );
}

type Role = "lecturer" | "admin";

/** What waits for this person first, then what is going on, then what is over. */
export async function MbkmList({ role }: { role: Role }) {
  const t = await getTranslations("mbkm.list");
  const mbkms = await getMbkms();
  if (mbkms.length === 0) {
    return (
      <p className="max-w-[70ch] text-muted-foreground">{t(role === "lecturer" ? "emptyLecturer" : "emptyAdmin")}</p>
    );
  }
  const waiting = mbkms.filter((row) => mbkmTask(row, role) !== null);
  const others = mbkms.filter((row) => !waiting.includes(row));
  const isOver = ({ status }: Mbkm) => status === "finished" || status === "rejected";
  const groups = [
    { key: "waiting", rows: waiting },
    { key: "running", rows: others.filter((row) => !isOver(row)) },
    { key: "over", rows: others.filter(isOver) },
  ] as const;
  const supervisors = role === "admin" && waiting.length > 0 ? await getSupervisors() : undefined;

  return (
    <div className="flex flex-col gap-8">
      {groups.map(({ key, rows }) =>
        rows.length === 0 && key !== "waiting" ? null : (
          <section key={key} className="flex flex-col gap-3">
            <h2 className="text-lg font-bold">{t(key)}</h2>
            {rows.length === 0 ? <p className="text-muted-foreground">{t("nothing")}</p> : null}
            {rows.map((mbkm) => {
              const task = mbkmTask(mbkm, role);
              const about = { mbkmId: mbkm.id, student: mbkm.studentName };
              return (
                <MbkmCard key={mbkm.id} mbkm={mbkm} isOpen={task === "review"}>
                  {task === "review" ? (
                    <>
                      <ReviewDialog {...about} isApproved={false} />
                      <ReviewDialog {...about} isApproved supervisors={supervisors} />
                    </>
                  ) : task === "grade" ? (
                    <GradeDialog {...about} courses={mbkm.courses} />
                  ) : null}
                </MbkmCard>
              );
            })}
          </section>
        ),
      )}
    </div>
  );
}

/** "Magang dan KKN" has two lists for lecturers and admins. */
export async function InternshipTabs({ role, current }: { role: Role; current: "internship" | "mbkm" }) {
  const t = await getTranslations("mbkm");
  const nav = await getTranslations("nav.items");
  const count = (await getMbkms()).filter((row) => mbkmTask(row, role) !== null).length;
  return (
    <TabLinks
      label={t("tabs")}
      current={current}
      options={[
        { value: "internship", label: nav("internship.label"), href: `/${role}/internship` },
        {
          value: "mbkm",
          label: count > 0 ? t("tabWaiting", { count }) : t("tab"),
          href: `/${role}/internship?course=mbkm`,
        },
      ]}
    />
  );
}

/** On the home pages of lecturers and admins. Often nothing. */
export async function MbkmCallout({ role }: { role: Role }) {
  const tasks = (await getMbkms()).map((row) => mbkmTask(row, role)).filter((task) => task !== null);
  if (tasks.length === 0) return null;
  const t = await getTranslations("mbkm");
  return (
    <section className="flex flex-col gap-3 rounded-md border bg-surface p-4 md:flex-row md:items-center md:justify-between">
      <p>{t("home", { count: tasks.length })}</p>
      <Button asChild className="self-start md:self-auto">
        <Link href={`/${role}/internship?course=mbkm`}>{t("open")}</Link>
      </Button>
    </section>
  );
}
