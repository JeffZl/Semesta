import { DataTable } from "@/components/data-table";

type Line = { label: string; value: string; note?: string };

/** The words of a paper with one table. The page and the PDF both use it, so they always match. */
export type TablePaper = {
  language: string;
  university: string;
  title: string;
  watermark: string;
  note: string;
  footer: string;
  identity: readonly Line[];
  /** On the PDF, `isMedium` has room for the name of a room and `isWide` for the name of a course. */
  columns: readonly { key: string; label: string; isNumber?: boolean; isMedium?: boolean; isWide?: boolean }[];
  /** A note is a line of its own below the row, for something that must not be missed. */
  rows: readonly { id: string; cells: Record<string, string>; note?: string }[];
  totals: readonly Line[];
};

export function PaperSheet({ paper }: { paper: TablePaper }) {
  return (
    <article className="flex max-w-220 flex-col gap-6 rounded-md border bg-surface p-4 md:p-8">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-foreground pb-4">
        <div>
          <p className="text-sm text-muted-foreground">{paper.university}</p>
          <h2 className="text-lg font-bold">{paper.title}</h2>
        </div>
        <p className="rounded-sm border-2 px-2 py-1 text-sm font-bold text-muted-foreground">{paper.watermark}</p>
      </header>
      <dl className="grid gap-x-8 gap-y-3 md:grid-cols-2">
        {paper.identity.map(({ label, value, note }) => (
          <div key={label} className="min-w-0">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="font-medium [overflow-wrap:anywhere] tabular-nums">
              {value}
              {note ? <span className="block text-sm text-absent">{note}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
      <DataTable
        label={paper.title}
        rows={paper.rows}
        rowKey={(row) => row.id}
        columns={paper.columns.map(({ key, label, isNumber }, index) => ({
          key,
          label,
          isNumber,
          isTitle: index === 0,
          cell: (row: TablePaper["rows"][number]) =>
            index === 0 && row.note ? (
              <>
                {row.cells[key]}
                <span className="block text-sm text-absent">{row.note}</span>
              </>
            ) : (
              row.cells[key]
            ),
        }))}
      />
      <dl className="flex flex-col gap-2 border-t-2 border-foreground pt-4">
        {paper.totals.map(({ label, value }) => (
          <div key={label} className="flex items-baseline justify-between gap-4">
            <dt>{label}</dt>
            <dd className="font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">{paper.note}</p>
    </article>
  );
}
