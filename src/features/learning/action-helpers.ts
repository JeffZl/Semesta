import "server-only";

import { revalidatePath } from "next/cache";
import type { z } from "zod";

import { pushSoon } from "@/features/push/deliver";
import type { Role } from "@/lib/auth/roles";
import { getProfile, type Profile } from "@/lib/auth/session";

import { toLearningError, type LearningError, type LearningResult } from "./schemas";

export const fail = (value: unknown): { ok: false; code: LearningError } => ({
  ok: false,
  code: toLearningError(value),
});
export const firstIssue = (error: z.ZodError) => fail(error.issues[0]?.message);
/** The generated types do not know that these arguments may be empty. */
export const orNull = (value: string | null | undefined) => (value || null) as string;

/** With a rubric the database adds up the points, so there is no score to send. */
export const resultArguments = ({ score, points }: { score: number | null; points: Record<string, number> | null }) =>
  points === null ? { p_score: score as number } : { p_score: null as unknown as number, p_points: points };

export const signedInAs = async (...roles: Role[]): Promise<Profile | null> => {
  const profile = await getProfile();
  return profile && roles.includes(profile.role) ? profile : null;
};
export const done = (): LearningResult => {
  pushSoon();
  revalidatePath("/", "layout");
  return { ok: true };
};
