export const PERIODS = ["normal", "krs", "uts", "uas", "antara"] as const;
export type Period = (typeof PERIODS)[number];

export const isPeriod = (value: unknown): value is Period => (PERIODS as readonly unknown[]).includes(value);

/** The teaching week that today falls in. Week 0 is the week before the semester starts. */
export const PERIOD_WEEK: Record<Period, number> = { normal: 6, krs: 0, uts: 8, uas: 16, antara: 3 };
