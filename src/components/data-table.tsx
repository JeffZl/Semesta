import { cn } from "@/lib/utils";

export type Column<Row> = {
  key: string;
  label: string;
  cell: (row: Row) => React.ReactNode;
  /** The name of the row. Shown first and larger on phones. */
  isTitle?: boolean;
  /** Less important, so tablets leave it out. Phones and desktops show it. */
  isExtra?: boolean;
  /** Only a detail, so just desktops show it. */
  isDetail?: boolean;
  /** Buttons. The label is only for screen readers. */
  isAction?: boolean;
  isNumber?: boolean;
};

type Props<Row> = {
  label: string;
  columns: readonly Column<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
};

/**
 * A table on tablets and desktops. On phones each row is a small stack with its own labels.
 * The roles are written out, because changing the display on phones removes them.
 */
export function DataTable<Row>({ label, columns, rows, rowKey }: Props<Row>) {
  return (
    <div className="overflow-hidden rounded-md border bg-surface">
      <table role="table" aria-label={label} className="w-full text-left max-md:block">
        <thead role="rowgroup" className="max-md:sr-only">
          <tr role="row" className="border-b">
            {columns.map((column) => (
              <th
                key={column.key}
                role="columnheader"
                scope="col"
                className={cn(
                  "px-3 py-3 text-sm font-medium text-muted-foreground",
                  column.isExtra && "md:max-lg:hidden",
                  column.isDetail && "max-lg:hidden",
                  column.isNumber && "text-right",
                )}
              >
                {column.isAction ? <span className="sr-only">{column.label}</span> : column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className="divide-y max-md:block">
          {rows.map((row) => (
            <tr key={rowKey(row)} role="row" className="max-md:flex max-md:flex-col max-md:gap-1 max-md:p-4">
              {columns.map((column) => {
                const content = column.cell(row);
                // On a phone a label without a value says nothing.
                const isEmpty = content === null || content === undefined || content === "";
                return (
                  <td
                    key={column.key}
                    role="cell"
                    className={cn(
                      "min-w-0 [overflow-wrap:anywhere] md:px-3 md:py-2",
                      column.isTitle && "font-medium",
                      column.isDetail && "hidden lg:table-cell",
                      !column.isTitle &&
                        !column.isAction &&
                        !column.isDetail &&
                        (isEmpty
                          ? "max-md:hidden"
                          : "max-md:flex max-md:justify-between max-md:gap-4 max-md:text-right"),
                      column.isExtra && "md:max-lg:hidden",
                      column.isNumber && "whitespace-nowrap tabular-nums md:text-right",
                      column.isAction && "max-md:pt-2 md:text-right",
                    )}
                  >
                    {column.isTitle || column.isAction ? null : (
                      <span aria-hidden className="shrink-0 text-left text-muted-foreground md:hidden">
                        {column.label}
                      </span>
                    )}
                    {column.isAction ? (
                      <div className="flex flex-wrap gap-2 md:flex-nowrap md:justify-end">{content}</div>
                    ) : (
                      <div className="min-w-0">{content}</div>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
