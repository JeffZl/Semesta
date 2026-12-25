import { Download } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

export function DownloadButton({ classId }: { classId: string }) {
  const t = useTranslations("syllabus");
  return (
    <Button asChild variant="outline">
      <a href={`/api/syllabus/${classId}`}>
        <Download aria-hidden />
        {t("download")}
      </a>
    </Button>
  );
}
