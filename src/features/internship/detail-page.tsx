import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { BackLink } from "@/features/learning/class-frame";

import { InternshipView } from "./internship-view";
import { getInternship } from "./queries";

/** One internship for its coordinator, its supervisor, and admins. */
export async function InternshipDetailPage(props: { internshipId: string; role: "lecturer" | "admin" }) {
  const internship = await getInternship(props.internshipId);
  if (!internship) notFound();
  const t = await getTranslations("internship");
  return (
    <div className="flex flex-col gap-6">
      <BackLink href={`/${props.role}/internship`}>{t("back")}</BackLink>
      <h1 className="text-xl font-bold">{internship.studentName}</h1>
      <InternshipView internship={internship} viewer={props.role} />
    </div>
  );
}
