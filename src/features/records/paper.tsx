import { DataTable } from "@/components/data-table";

import type { PaperText } from "./text";

/** A KHS or transcript on screen, in the same order and with the same words as its PDF. */
export function Paper({ text }: { text: PaperText }) {
  return (
    <article className="flex max-w-220 flex-col gap-6 rounded-md border bg-surface p-4 md:p-8">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-foreground pb-4">
        <div>
          <p className="text-sm text-muted-foreground">{text.university}</p>
          <h2 className="text-lg font-bold">{text.title}</h2>
        </div>
        <p className="rounded-sm border-2 px-2 py-1 text-sm font-bold text-muted-foreground">{text.watermark}</p>
      </header>
      <dl className="grid gap-x-8 gap-y-3 md:grid-cols-2">
        {text.identity.map(({ label, value }) => (
          <div key={label} className="min-w-0">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="font-medium [overflow-wrap:anywhere] tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {text.parts.map((part) => (
        <section key={part.id} className="flex flex-col gap-2">
          {part.title ? <h3 className="font-bold">{part.title}</h3> : null}
          <DataTable
            label={part.title ?? text.title}
            rows={part.rows}
            rowKey={(row) => row.id}
            columns={[
              { key: "course", label: text.columns.course, isTitle: true, cell: (row) => row.course },
              { key: "code", label: text.columns.code, cell: (row) => row.code },
              { key: "sks", label: text.columns.sks, isNumber: true, cell: (row) => row.sks },
              {
                key: "letter",
                label: text.columns.letter,
                isNumber: true,
                cell: (row) => <span className="font-bold">{row.letter}</span>,
              },
              { key: "points", label: text.columns.points, isNumber: true, isDetail: true, cell: (row) => row.points },
              { key: "total", label: text.columns.total, isNumber: true, isDetail: true, cell: (row) => row.total },
            ]}
          />
        </section>
      ))}
      <dl className="flex flex-col gap-2 border-t-2 border-foreground pt-4">
        {text.totals.map(({ label, value }) => (
          <div key={label} className="flex items-baseline justify-between gap-4">
            <dt>{label}</dt>
            <dd className="font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">{text.note}</p>
    </article>
  );
}
