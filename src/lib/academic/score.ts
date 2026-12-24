const SCORE = /^\d{1,3}([.,]\d{1,2})?$/;

/** Reads "87,5" and "87.5". Empty text is null, and anything that is not a score is undefined. */
export function parseScore(text: string): number | null | undefined {
  const value = text.trim();
  if (value === "") return null;
  if (!SCORE.test(value)) return undefined;
  const score = Number(value.replace(",", "."));
  return score <= 100 ? score : undefined;
}
