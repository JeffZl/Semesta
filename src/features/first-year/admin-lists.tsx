import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { Person } from "@/components/avatar";
import { DataTable } from "@/components/data-table";
import { LinkSelect } from "@/components/link-select";
import { EventWhen } from "@/features/events/event-when";
import { localized } from "@/i18n/localized";
import { FIRST_STEPS, openSteps } from "@/lib/academic/first-year";

import {
  DayDialog,
  DeleteGroupDialog,
  DeleteNoteDialog,
  FillGroupsButton,
  GroupDialog,
  NoteDialog,
  PlaceDialog,
} from "./dialogs";
import {
  countArrivals,
  getDays,
  getFirstYears,
  getGroups,
  getMentorOptions,
  getNotes,
  type FirstYear,
} from "./queries";
import { NOTE_KINDS } from "./schemas";

/** Everyone in their first year, with what each of them still has to do. */
export async function StudentList({ isOpenOnly }: { isOpenOnly: boolean }) {
  const t = await getTranslations("firstYear.admin");
  const grades = await getTranslations("grades.paper");
  const groups = await getTranslations("firstYear.groups");
  const format = await getFormatter();
  const locale = await getLocale();
  const people = await getFirstYears();
  const open = people.filter((person) => openSteps(person).length > 0);
  const shown = (isOpenOnly ? open : people).toSorted((a, b) => openSteps(b).length - openSteps(a).length);
  if (people.length === 0) return <p className="text-muted-foreground">{t("empty")}</p>;
  return (
    <div className="flex flex-col gap-4">
      <p className="font-medium tabular-nums">{t("progress", { open: open.length, total: people.length })}</p>
      <div className="md:w-72">
        <LinkSelect
          label={t("filter")}
          value={isOpenOnly ? "open" : ""}
          options={[
            { value: "", label: t("all", { count: people.length }), href: "/admin/first-year" },
            { value: "open", label: t("open", { count: open.length }), href: "/admin/first-year?only=open" },
          ]}
        />
      </div>
      {shown.length === 0 ? (
        <p className="text-muted-foreground">{t("everyoneDone")}</p>
      ) : (
        <DataTable
          label={t("students")}
          rows={shown}
          rowKey={({ id }) => id}
          columns={[
            { key: "name", label: grades("name"), isTitle: true, cell: ({ name }) => <Person name={name} /> },
            { key: "nim", label: grades("nim"), isExtra: true, cell: ({ nim }) => nim },
            {
              key: "program",
              label: grades("program"),
              isDetail: true,
              cell: ({ program }) => localized(program, locale),
            },
            {
              key: "group",
              label: groups("group"),
              cell: ({ group }) => (group === null ? t("noGroup") : groups("name", { number: group })),
            },
            {
              key: "done",
              label: t("done"),
              isNumber: true,
              cell: (row) =>
                t("doneOf", { done: FIRST_STEPS.length - openSteps(row).length, total: FIRST_STEPS.length }),
            },
            {
              key: "missing",
              label: t("missing"),
              cell: (row) =>
                openSteps(row).length === 0
                  ? t("nothing")
                  : format.list(
                      openSteps(row).map((step) => t(`short.${step}`)),
                      { type: "conjunction" },
                    ),
            },
          ]}
        />
      )}
    </div>
  );
}

/** The days of the PKKMB. Each has its own page with the QR code. */
export async function DayList() {
  const t = await getTranslations("firstYear.day");
  const [days, arrivals, people] = await Promise.all([getDays(), countArrivals(), getFirstYears()]);
  return (
    <div className="flex flex-col gap-4">
      <div>
        <DayDialog />
      </div>
      {days.length === 0 ? (
        <p className="max-w-[70ch] text-muted-foreground">{t("empty")}</p>
      ) : (
        <DataTable
          label={t("list")}
          rows={days}
          rowKey={({ id }) => id}
          columns={[
            {
              key: "title",
              label: t("title"),
              isTitle: true,
              cell: ({ id, title }) => (
                <Link
                  href={`/admin/first-year/days/${id}`}
                  className="inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline"
                >
                  {title}
                </Link>
              ),
            },
            { key: "when", label: t("when"), cell: (day) => <EventWhen event={day} /> },
            { key: "location", label: t("location"), isExtra: true, cell: ({ location }) => location },
            {
              key: "here",
              label: t("here"),
              isNumber: true,
              cell: ({ id }) => t("hereOf", { count: arrivals.get(id) ?? 0, total: people.length }),
            },
          ]}
        />
      )}
    </div>
  );
}

/** Every gugus with its kakak pendamping, and who has none yet. */
export async function GroupList() {
  const t = await getTranslations("firstYear.groups");
  const [groups, people, mentors] = await Promise.all([getGroups(), getFirstYears(), getMentorOptions()]);
  const placed = new Set(groups.flatMap(({ memberIds }) => memberIds));
  const waiting = people.filter(({ id }) => !placed.has(id));
  const taken = new Set(groups.map(({ mentor }) => mentor?.id));
  const free = mentors.filter(({ id }) => !taken.has(id));
  const options = groups.map(({ id, number }) => ({ id, number }));
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <div>
          <GroupDialog mentors={free} />
        </div>
        {waiting.length > 0 && groups.length > 0 ? <FillGroupsButton /> : null}
      </div>
      {waiting.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold">{t("waiting", { count: waiting.length })}</h2>
          <MemberList people={waiting} groups={options} />
        </section>
      ) : null}
      {groups.length === 0 ? <p className="max-w-[70ch] text-muted-foreground">{t("empty")}</p> : null}
      {groups.map((group) => (
        <section key={group.id} className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-lg font-bold">{t("name", { number: group.number })}</h2>
              <p className="text-muted-foreground">
                {group.mentor ? t("ledBy", { name: group.mentor.name }) : t("noMentor")}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <GroupDialog
                mentors={[...mentors.filter(({ id }) => id === group.mentor?.id), ...free]}
                group={{ id: group.id, number: group.number, mentorId: group.mentor?.id ?? "" }}
              />
              {group.memberIds.length === 0 ? <DeleteGroupDialog groupId={group.id} number={group.number} /> : null}
            </div>
          </div>
          {group.memberIds.length === 0 ? (
            <p className="text-muted-foreground">{t("noMembers")}</p>
          ) : (
            <details className="rounded-md border bg-surface">
              <summary className="flex min-h-11 cursor-pointer items-center px-4 font-medium">
                {t("members", { count: group.memberIds.length })}
              </summary>
              <MemberList
                people={people.filter(({ id }) => group.memberIds.includes(id))}
                groups={options}
                current={group.id}
              />
            </details>
          )}
        </section>
      ))}
    </div>
  );
}

type MembersProps = {
  people: readonly FirstYear[];
  groups: readonly { id: string; number: number }[];
  current?: string;
};

function MemberList({ people, groups, current }: MembersProps) {
  return (
    <ul className={current ? "divide-y border-t" : "divide-y rounded-md border bg-surface"}>
      {people.map(({ id, name, nim }) => (
        <li key={id} className="flex items-center justify-between gap-3 px-4 py-2">
          <Person name={name} detail={nim} />
          {groups.length > (current ? 1 : 0) ? (
            <PlaceDialog student={{ id, name }} groups={groups} current={current} />
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** What new students read about the campus. The six terms are part of the app. */
export async function NoteList() {
  const t = await getTranslations("firstYear.campus");
  const notes = await getNotes();
  return (
    <div className="flex flex-col gap-8">
      <p className="max-w-[70ch] text-muted-foreground">{t("adminHint")}</p>
      {NOTE_KINDS.map((kind) => (
        <section key={kind} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold">{t(`${kind}.title`)}</h2>
            <NoteDialog kind={kind} />
          </div>
          {notes.some((note) => note.kind === kind) ? (
            <ul className="divide-y rounded-md border bg-surface">
              {notes
                .filter((note) => note.kind === kind)
                .map((note) => (
                  <li key={note.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-start md:justify-between">
                    <div className="min-w-0">
                      <h3 className="font-medium [overflow-wrap:anywhere]">{note.title}</h3>
                      <p className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line text-muted-foreground">
                        {note.body}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <NoteDialog key={`${note.title} ${note.body}`} kind={kind} note={note} />
                      <DeleteNoteDialog note={note} />
                    </div>
                  </li>
                ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">{t(`${kind}.empty`)}</p>
          )}
        </section>
      ))}
    </div>
  );
}
