import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { getStudentName } from "@/features/krs/queries";
import { BackLink } from "@/features/learning/class-frame";
import { getActiveSemester } from "@/features/schedule/queries";

import { PlanEditor } from "./plan-editor";
import { getPlan } from "./queries";

type Props = {
  studentId: string;
  /** For the dosen wali, who only reads. */
  backHref?: string;
};

/** What a student wants to take until graduation, with the warnings and the IPS and IPK it would give. */
export async function PlanPage({ studentId, backHref }: Props) {
  const t = await getTranslations("plan");
  const isOwn = !backHref;
  const plan = await getPlan(studentId, new Date());
  if (!plan && (await getActiveSemester())) notFound();

  return (
    <div className="flex flex-col gap-6">
      {backHref ? <BackLink href={backHref}>{t("back")}</BackLink> : null}
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-bold">
          {isOwn ? t("title") : t("ofStudent", { name: await getStudentName(studentId, "lecturer") })}
        </h1>
        <p className="max-w-[70ch] text-muted-foreground">{t(isOwn ? "intro" : "introAdvisor")}</p>
      </div>
      {plan ? <PlanEditor plan={plan} canEdit={isOwn} /> : <p className="text-muted-foreground">{t("noSemester")}</p>}
    </div>
  );
}
