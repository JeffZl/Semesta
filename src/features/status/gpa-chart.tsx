import { useFormatter, useTranslations } from "next-intl";

import { GPA } from "@/i18n/formats";
import { cn } from "@/lib/utils";

type Point = {
  id: string;
  /** Empty for a semester antara. */ number: number | null;
  label: string;
  ips: number | null;
  ipk: number | null;
};

const MAX = 4;
const LINES = [0, 1, 2, 3, 4] as const;
const y = (value: number) => 100 - (value / MAX) * 100;

/** The parts of a line between semesters without a value. */
function paths(values: readonly (number | null)[], x: (index: number) => number): string {
  return values
    .map((value, index) => {
      if (value === null) return "";
      const isStart = index === 0 || values[index - 1] === null;
      return `${isStart ? "M" : "L"}${x(index)} ${y(value)}`;
    })
    .join(" ");
}

/**
 * IPS and IPK per semester. The table next to it has every number, so screen readers get only the
 * sentence. The lines differ in shape too: IPK is solid, and IPS is dashed with open points.
 */
export function GpaChart({ points }: { points: readonly Point[] }) {
  const t = useTranslations("studentStatus.chart");
  const format = useFormatter();
  const graded = points.filter(({ ips }) => ips !== null);
  // One semester is a point, not a line.
  if (graded.length < 2) return <p className="text-muted-foreground">{t("empty")}</p>;

  const x = (index: number) => ((index + 0.5) / points.length) * 100;
  const gpa = (value: number) => format.number(value, GPA);
  const best = graded.reduce((high, point) => (point.ips! > high.ips! ? point : high));
  const lowest = graded.reduce((low, point) => (point.ips! < low.ips! ? point : low));

  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="max-w-[70ch]">
        {t("summary", {
          best: gpa(best.ips!),
          bestSemester: best.label,
          lowest: gpa(lowest.ips!),
          lowestSemester: lowest.label,
        })}
      </figcaption>
      <div aria-hidden className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <span className="flex items-center gap-2">
          <span className="h-0.5 w-8 bg-primary" />
          {t("ipk")}
        </span>
        <span className="flex items-center gap-2">
          <span className="w-8 border-t-2 border-dashed border-muted-foreground" />
          {t("ips")}
        </span>
      </div>
      <div
        aria-hidden
        className="grid grid-cols-[2rem_minmax(0,1fr)] gap-y-2 text-xs text-muted-foreground tabular-nums"
      >
        <div className="relative h-44">
          {LINES.map((value) => (
            <span key={value} className="absolute right-2 -translate-y-1/2" style={{ top: `${y(value)}%` }}>
              {format.number(value)}
            </span>
          ))}
        </div>
        <div className="relative h-44">
          {LINES.map((value) => (
            <span key={value} className="absolute inset-x-0 border-t" style={{ top: `${y(value)}%` }} />
          ))}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
            <path
              d={paths(
                points.map(({ ips }) => ips),
                x,
              )}
              vectorEffect="non-scaling-stroke"
              className="fill-none stroke-muted-foreground stroke-2"
              strokeDasharray="5 4"
            />
            <path
              d={paths(
                points.map(({ ipk }) => ipk),
                x,
              )}
              vectorEffect="non-scaling-stroke"
              className="fill-none stroke-primary stroke-2"
            />
          </svg>
          {points.map((point, index) =>
            (["ips", "ipk"] as const).map((key) => {
              const value = point[key];
              if (value === null) return null;
              return (
                <span
                  key={`${point.id}-${key}`}
                  title={t("point", { semester: point.label, name: key.toUpperCase(), value: gpa(value) })}
                  className="absolute flex size-6 -translate-1/2 items-center justify-center"
                  style={{ left: `${x(index)}%`, top: `${y(value)}%` }}
                >
                  <span
                    className={cn(
                      "size-2.5 rounded-full border-2",
                      key === "ipk" ? "border-background bg-primary" : "border-muted-foreground bg-background",
                    )}
                  />
                </span>
              );
            }),
          )}
        </div>
        <span />
        <div className="grid" style={{ gridTemplateColumns: `repeat(${points.length}, minmax(0, 1fr))` }}>
          {points.map((point) => (
            <span key={point.id} className="text-center">
              {point.number === null ? t("short") : format.number(point.number)}
            </span>
          ))}
        </div>
        <span />
        <span className="text-center">{t("axis")}</span>
      </div>
    </figure>
  );
}
