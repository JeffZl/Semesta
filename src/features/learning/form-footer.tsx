import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { DialogClose } from "@/components/ui/dialog";

/** The error of the whole form, and its two buttons. */
export function FormFooter({ error, submit, isBusy }: { error: string | null; submit: string; isBusy: boolean }) {
  const t = useTranslations("learning.form");
  return (
    <>
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {error}
      </p>
      <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
        <DialogClose asChild>
          <Button type="button" variant="outline">
            {t("cancel")}
          </Button>
        </DialogClose>
        <Button type="submit" disabled={isBusy}>
          {isBusy ? t("saving") : submit}
        </Button>
      </div>
    </>
  );
}
