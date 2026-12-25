import { useTranslations } from "next-intl";

import { RunButton } from "@/features/groups/run-button";

import { setPostingStopped } from "./actions";

/** Owner only. Stops every new post and message at once, for all accounts. */
export function PostingSwitch({ isStopped }: { isStopped: boolean }) {
  const t = useTranslations("demoPanel.posting");
  return (
    <RunButton variant="outline" action={setPostingStopped.bind(null, !isStopped)}>
      {t(isStopped ? "allow" : "stop")}
    </RunButton>
  );
}
