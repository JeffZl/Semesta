"use client";

import { useTranslations } from "next-intl";

import { CountAction } from "@/components/count-action";

import { fillGroups } from "./actions";

/** Places everyone without a group. */
export function FillButton({ assignmentId, count }: { assignmentId: string; count: number }) {
  const t = useTranslations("groups.board");
  const errors = useTranslations("errors.learning");
  return (
    <CountAction
      label={t("fill")}
      confirm={{ title: t("fillTitle", { count }), body: t("fillBody") }}
      action={() => fillGroups(assignmentId)}
      resultText={(placed) => t("filled", { count: placed })}
      errorText={(code) => errors(code)}
    />
  );
}
