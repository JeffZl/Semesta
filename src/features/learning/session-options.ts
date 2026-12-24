import { getTranslations } from "next-intl/server";

import type { SessionOption } from "./material-dialog";
import type { ClassSummary } from "./queries";

/** Such as "Pertemuan 3: Prinsip utama", or the name of the exam. */
export async function sessionOptions(sessions: ClassSummary["sessions"]): Promise<SessionOption[]> {
  const t = await getTranslations("learning");
  const schedule = await getTranslations("schedule");
  return sessions.map(({ id, number, type, topic }) => {
    const name = type === "lecture" ? t("session", { number }) : schedule(`type.${type}`);
    return { id, label: topic ? `${name}: ${topic}` : name };
  });
}
