import { z } from "zod";

/** The database checks the same length. */
export const LONGEST_POST = 2000;

export const postBody = z.string().trim().min(1, { error: "body_required" }).max(LONGEST_POST, { error: "too_long" });

export const questionSchema = z.object({
  classId: z.uuid(),
  title: z.string().trim().min(1, { error: "title_required" }).max(200, { error: "title_required" }),
  body: postBody,
});

/** What an open page can watch for changes. */
export const LIVE_KINDS = ["class", "question", "group", "conversation", "inbox"] as const;
export type LiveKind = (typeof LIVE_KINDS)[number];
