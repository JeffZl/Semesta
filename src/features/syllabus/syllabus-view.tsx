import { getTranslations } from "next-intl/server";

import { DataTable } from "@/components/data-table";

import type { Syllabus, SyllabusContent } from "./queries";
import { syllabusText } from "./text";

/** The whole RPS on a page. */
export async function SyllabusView({ syllabus, content }: { syllabus: Syllabus; content: SyllabusContent }) {
  const t = await getTranslations("syllabus");
  const text = await syllabusText(syllabus, content);
  const none = <span className="text-muted-foreground">{t("notFilled")}</span>;
  const list = (items: readonly string[]) =>
    items.length === 0 ? (
      <p>{none}</p>
    ) : (
      <ol className="flex max-w-[70ch] list-decimal flex-col gap-1 pl-6">
        {items.map((item, index) => (
          <li key={index} className="[overflow-wrap:anywhere]">
            {item}
          </li>
        ))}
      </ol>
    );
  const sections = [
    {
      title: text.headings.description,
      body: text.description ? (
        <p className="max-w-[70ch] [overflow-wrap:anywhere] whitespace-pre-line">{text.description}</p>
      ) : (
        <p>{none}</p>
      ),
    },
    { title: text.headings.outcomes, body: list(text.outcomes) },
    { title: text.headings.weights, body: <p className="tabular-nums">{text.weights}</p> },
    {
      title: text.headings.plan,
      body: (
        <DataTable
          label={text.headings.plan}
          rows={text.rows}
          rowKey={(row) => row.id}
          columns={[
            {
              key: "session",
              label: text.columns.session,
              isTitle: true,
              cell: (row) => <span className="tabular-nums md:whitespace-nowrap">{row.session}</span>,
            },
            { key: "topic", label: text.columns.topic, cell: (row) => row.topic || (row.isExam ? null : none) },
            { key: "goal", label: text.columns.goal, cell: (row) => row.goal },
            { key: "activity", label: text.columns.activity, cell: (row) => row.activity },
          ]}
        />
      ),
    },
    { title: text.headings.readings, body: list(text.readings) },
  ];
  return (
    <div className="flex flex-col gap-8">
      {sections.map(({ title, body }) => (
        <section key={title} className="flex flex-col gap-2">
          <h2 className="text-lg font-bold">{title}</h2>
          {body}
        </section>
      ))}
    </div>
  );
}
