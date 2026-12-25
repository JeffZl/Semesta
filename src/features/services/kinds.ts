/** Letters are decided by an admin and become a PDF. */
export const LETTER_KINDS = ["active_letter", "internship_letter", "research_letter"] as const;
export type LetterKind = (typeof LETTER_KINDS)[number];

export const REQUEST_KINDS = [...LETTER_KINDS, "study_leave"] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];

/** These introduce the student to a place, so they need an address. */
export const isIntroduction = (kind: RequestKind): kind is "internship_letter" | "research_letter" =>
  kind === "internship_letter" || kind === "research_letter";
