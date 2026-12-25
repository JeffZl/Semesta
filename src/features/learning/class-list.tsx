import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";

import { getSessionStates } from "@/features/attendance/queries";
import { SessionStrip } from "@/components/session-strip";
import { localized } from "@/i18n/localized";

import { NextSession } from "./next-session";
import { getMyClasses, toCells } from "./queries";

/** The classes of this semester, each with its session strip. */
export async function ClassList({ role, profileId }: { role: "student" | "lecturer"; profileId: string }) {
  const t = await getTranslations("learning");
  const locale = await getLocale();
  const classes = await getMyClasses(role, profileId);
  const states = await getSessionStates(role, classes.map(({ id }) => id).join(","));
  const now = new Date();

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-bold">{t(role === "student" ? "mine" : "teaching")}</h1>
      {classes.length === 0 ? (
        <p className="max-w-[70ch] text-muted-foreground">{t(role === "student" ? "empty" : "emptyTeaching")}</p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {classes.map((item) => (
            <li key={item.id} className="flex min-w-0 flex-col gap-3 rounded-md border bg-surface p-4">
              <div>
                <h2 className="font-medium">
                  <Link
                    href={`/${role}/classes/${item.id}`}
                    className="inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline"
                  >
                    {localized(item.name, locale)}
                  </Link>
                </h2>
                <p className="text-sm text-muted-foreground">
                  {t("classLine", { code: item.code, section: item.section })}
                  {role === "student" ? <span className="block">{item.lecturerName}</span> : null}
                </p>
              </div>
              {item.kind !== "regular" ? (
                <p className="text-sm text-muted-foreground">
                  {t(item.kind === "thesis" ? "thesisClass" : "internshipClass")}
                </p>
              ) : (
                <>
                  <SessionStrip cells={toCells(item.sessions, states, now)} />
                  <NextSession sessions={item.sessions} now={now} />
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
