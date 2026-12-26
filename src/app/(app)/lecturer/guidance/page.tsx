import { getTranslations } from "next-intl/server";

import { navMetadata } from "@/features/admin/page-parts";
import { WaitingClaims } from "@/features/graduation/points";
import { KrsTable } from "@/features/krs/krs-table";
import { getAdvisees } from "@/features/krs/queries";
import { LowGpaAdvisees } from "@/features/records/low-gpa";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("guidance");

export default async function Page() {
  await requireRole("lecturer");
  const t = await getTranslations("krs.review");
  const advisees = await getAdvisees();
  const isWaiting = ({ status }: (typeof advisees)[number]) => status === "submitted";
  // Those who wait come first. The rest stays in order of name.
  const rows = [...advisees.filter(isWaiting), ...advisees.filter((row) => !isWaiting(row))];

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-bold">{t("title")}</h1>
      <LowGpaAdvisees advisees={advisees} />
      <WaitingClaims />
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{t("advisees")}</h2>
        {rows.length > 0 ? (
          <>
            <p>{t("waiting", { count: advisees.filter(isWaiting).length })}</p>
            <KrsTable label={t("advisees")} rows={rows} path="/lecturer/guidance" canReview />
          </>
        ) : (
          <p className="text-muted-foreground">{t("noAdvisees")}</p>
        )}
      </section>
    </div>
  );
}
