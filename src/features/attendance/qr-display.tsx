"use client";

import { encodeQR } from "qr";
import { useTranslations } from "next-intl";
import { useMemo } from "react";

/** Cameras need this much white around a code. */
const QUIET_ZONE = 4;

type Props = {
  code: string;
  /** What it is, for screen readers. */
  label?: string;
  /** How much of the time of this code is over, in milliseconds. */
  elapsed: number;
  duration: number;
};

/** White behind the code in both themes, because scanners need the contrast. The ring counts down. */
export function QrDisplay({ code, label, elapsed, duration }: Props) {
  const t = useTranslations("attendance");
  const { path, size } = useMemo(() => {
    const modules = encodeQR(code, "raw", { border: QUIET_ZONE, ecc: "medium" });
    return {
      size: modules.length,
      path: modules.flatMap((row, y) => row.flatMap((isDark, x) => (isDark ? [`M${x} ${y}h1v1h-1z`] : []))).join(""),
    };
  }, [code]);

  return (
    <div className="relative aspect-square w-full rounded-md bg-white">
      <svg
        role="img"
        aria-label={label ?? t("qrLabel")}
        data-code={code}
        viewBox={`0 0 ${size} ${size}`}
        shapeRendering="crispEdges"
        className="size-full"
      >
        <path d={path} fill="black" />
      </svg>
      <svg aria-hidden viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 size-full">
        <rect x="1" y="1" width="98" height="98" rx="2" fill="none" stroke="#e7e5e4" strokeWidth="1.5" />
        <rect
          key={code}
          x="1"
          y="1"
          width="98"
          height="98"
          rx="2"
          fill="none"
          stroke="#14532d"
          strokeWidth="1.5"
          pathLength="100"
          strokeDasharray="100"
          className="motion-reduce:hidden"
          style={{ animation: `qr-ring ${duration}ms linear ${-elapsed}ms both` }}
        />
      </svg>
    </div>
  );
}
