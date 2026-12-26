import { getTranslations } from "next-intl/server";

import { getNotes, type CampusNote } from "./queries";
import type { NoteKind } from "./schemas";

const TERMS = ["SKS", "KRS", "IPS", "IPK", "UTS", "UAS"] as const;

/** Six words that nobody knows on the first day, then what admins wrote about the campus. */
export async function CampusInfo() {
  const t = await getTranslations("firstYear.campus");
  const notes = await getNotes();
  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{t("terms")}</h2>
        <dl className="divide-y rounded-md border bg-surface">
          {TERMS.map((term) => (
            <div key={term} className="flex flex-col gap-1 p-4 md:flex-row md:gap-6">
              <dt className="font-bold md:w-16 md:shrink-0">{term}</dt>
              <dd className="max-w-[70ch]">{t(`meaning.${term}`)}</dd>
            </div>
          ))}
        </dl>
      </section>
      <Notes kind="place" notes={notes} />
      <Notes kind="question" notes={notes} />
    </div>
  );
}

async function Notes({ kind, notes }: { kind: NoteKind; notes: readonly CampusNote[] }) {
  const t = await getTranslations("firstYear.campus");
  const shown = notes.filter((note) => note.kind === kind);
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t(`${kind}.title`)}</h2>
      {shown.length === 0 ? (
        <p className="text-muted-foreground">{t(`${kind}.empty`)}</p>
      ) : kind === "place" ? (
        <ul className="divide-y rounded-md border bg-surface">
          {shown.map(({ id, title, body }) => (
            <li key={id} className="flex flex-col gap-1 p-4">
              <h3 className="font-medium [overflow-wrap:anywhere]">{title}</h3>
              <p className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line text-muted-foreground">{body}</p>
            </li>
          ))}
        </ul>
      ) : (
        <div className="divide-y rounded-md border bg-surface">
          {shown.map(({ id, title, body }) => (
            <details key={id} className="group px-4">
              <summary className="flex min-h-11 cursor-pointer items-center py-2 font-medium [overflow-wrap:anywhere]">
                {title}
              </summary>
              <p className="max-w-[70ch] pb-4 [overflow-wrap:anywhere] whitespace-pre-line text-muted-foreground">
                {body}
              </p>
            </details>
          ))}
        </div>
      )}
    </section>
  );
}
