import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";

/** Works without JavaScript: the page reads the code and goes to its own address. */
export function VerifyForm({ code = "", hasError = false }: { code?: string; hasError?: boolean }) {
  const t = useTranslations("events.verify");
  return (
    <form action="/verify" className="flex flex-col gap-4">
      <FormField label={t("code")} hint={t("codeHint")} error={hasError ? t("badCode") : null}>
        {(field) => (
          <Input
            {...field}
            name="code"
            defaultValue={code}
            maxLength={30}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
          />
        )}
      </FormField>
      <Button type="submit" className="self-start">
        {t("check")}
      </Button>
    </form>
  );
}
