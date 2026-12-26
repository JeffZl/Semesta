import { ExternalLink, FileText } from "lucide-react";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { FULL_DATE } from "@/i18n/formats";

import { deleteMaterial } from "./actions";
import type { ClassRole } from "./class-frame";
import { ConfirmButton } from "./confirm-button";
import { MaterialDialog } from "./material-dialog";
import { getMaterials, type ClassSummary, type Material } from "./queries";
import { sessionOptions } from "./session-options";

/** Files and links, grouped by session. The newest session comes first. */
export async function MaterialsTab({ role, found }: { role: ClassRole; found: ClassSummary }) {
  const t = await getTranslations("learning");
  const format = await getFormatter();
  const materials = await getMaterials(found.id);
  const options = await sessionOptions(found.sessions);
  const isAssistant = role === "assistant";
  const canAdd = (role === "lecturer" || isAssistant) && options.length > 0;
  // An assistant only sees the drafts they made, and what is published belongs to the lecturer.
  const canChange = (item: Material) => role === "lecturer" || (isAssistant && !item.isPublished);
  const now = new Date();
  const latest = found.sessions.filter(({ starts_at }) => new Date(starts_at) <= now).at(-1) ?? found.sessions[0];
  const groups = found.sessions
    .map((session) => ({ session, items: materials.filter(({ sessionId }) => sessionId === session.id) }))
    .filter(({ items }) => items.length > 0)
    .reverse();

  return (
    <div className="flex flex-col gap-6">
      {canAdd ? (
        <MaterialDialog
          classId={found.id}
          sessions={options}
          defaultSessionId={latest?.id ?? options[0]!.id}
          isDraftOnly={isAssistant}
        />
      ) : null}
      {groups.length === 0 ? (
        <p className="text-muted-foreground">{t(canAdd ? "materials.emptyLecturer" : "materials.empty")}</p>
      ) : null}
      {groups.map(({ session, items }) => (
        <section key={session.id} className="flex flex-col gap-2">
          <div>
            <h2 className="font-bold">
              {role === "admin" || isAssistant ? (
                options.find(({ id }) => id === session.id)?.label
              ) : (
                <Link
                  href={`/${role}/schedule/${session.id}`}
                  className="inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline"
                >
                  {options.find(({ id }) => id === session.id)?.label}
                </Link>
              )}
            </h2>
            <p className="text-sm text-muted-foreground">{format.dateTime(new Date(session.starts_at), FULL_DATE)}</p>
          </div>
          <ul className="divide-y rounded-md border bg-surface">
            {items.map((item) => (
              <li key={item.id} className="flex items-center gap-2 pr-2">
                <a
                  href={`/api/files/material/${item.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-md px-4 py-2 underline-offset-4 hover:underline"
                >
                  {item.url ? (
                    <ExternalLink aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                  ) : (
                    <FileText aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                  )}
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    {item.title}
                    <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                      {t(item.url ? "materials.link" : "materials.file")}
                      {item.isPublished ? null : (
                        <span className="rounded-md border border-dashed border-muted-foreground px-2 text-xs font-medium text-foreground">
                          {t("materials.draft")}
                        </span>
                      )}
                      {role === "lecturer" && item.isByAssistant ? t("materials.byAssistant") : null}
                    </span>
                  </span>
                </a>
                {canChange(item) ? (
                  <>
                    <MaterialDialog
                      classId={found.id}
                      sessions={options}
                      defaultSessionId={session.id}
                      material={item}
                      isDraftOnly={isAssistant}
                    />
                    <ConfirmButton
                      isIcon
                      label={t("materials.delete", { title: item.title })}
                      title={t("materials.deleteTitle", { title: item.title })}
                      body={t("materials.deleteBody")}
                      confirm={t("materials.confirmDelete")}
                      action={deleteMaterial.bind(null, item.id)}
                    />
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
