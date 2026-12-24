import type { ThesisStatus } from "./thesis";

export const GRADUATION_SKS = 144;
export const GRADUATION_MIN_GPA = 2.0;

/** What the database knows. The names of the missing courses are not needed to decide. */
export type GraduationFacts = {
  passedSks: number;
  gpa: number | null;
  /** Required courses that are not passed yet. */
  missing: number;
  thesis: ThesisStatus | null;
};

export type GraduationCheck = { code: "sks" | "courses" | "gpa" | "thesis"; isMet: boolean };

/** Every requirement, met or not. confirm_graduation checks the same in the database. */
export const graduationChecks = ({ passedSks, gpa, missing, thesis }: GraduationFacts): GraduationCheck[] => [
  { code: "sks", isMet: passedSks >= GRADUATION_SKS },
  { code: "courses", isMet: missing === 0 },
  { code: "gpa", isMet: (gpa ?? 0) >= GRADUATION_MIN_GPA },
  { code: "thesis", isMet: thesis === "finished" },
];

export const isReadyToGraduate = (facts: GraduationFacts): boolean =>
  graduationChecks(facts).every(({ isMet }) => isMet);
