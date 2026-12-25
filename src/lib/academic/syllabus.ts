/** The limits of an RPS. The database checks them again. */
export const MAX_OUTCOMES = 10;
export const MAX_READINGS = 20;
export const LONGEST_LINE = 500;
export const LONGEST_TOPIC = 200;
export const LONGEST_DESCRIPTION = 2000;

/** People write one item per line. Empty lines and spaces around a line do not count. */
export const toLines = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");

export type SyllabusDraft = {
  description: string;
  outcomes: readonly string[];
  lectures: readonly { number: number; topic: string }[];
};

/** What is still needed before students can see it. */
export function missingForPublishing({ description, outcomes, lectures }: SyllabusDraft): {
  description: boolean;
  outcomes: boolean;
  /** The numbers of the lectures without a topic. */
  topics: number[];
} {
  return {
    description: description.trim() === "",
    outcomes: outcomes.length === 0,
    topics: lectures.filter(({ topic }) => topic.trim() === "").map(({ number }) => number),
  };
}

export const isReadyToPublish = (draft: SyllabusDraft): boolean => {
  const missing = missingForPublishing(draft);
  return !missing.description && !missing.outcomes && missing.topics.length === 0;
};
