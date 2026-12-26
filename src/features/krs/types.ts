import type { KrsClass } from "@/lib/academic/krs";
import type { Attempt } from "@/lib/academic/grades";
import type { Term } from "@/lib/academic/semester";
import type { Json } from "@/lib/supabase/database.types";

export type KrsStatus = "draft" | "submitted" | "approved" | "rejected";

/** A class that can be chosen, with what people need to recognize it. */
export type OfferedClass = KrsClass & {
  code: string;
  name: Json;
  section: string;
  lecturerName: string;
  room: string | null;
  recommendedSemester: number;
  /** Whether there is a published RPS to read before choosing. */
  hasSyllabus: boolean;
  /** How many students wait for a seat, and this student's own place among them. */
  waiting: number;
  place: number | null;
};

export type SavedKrs = {
  id: string;
  status: KrsStatus;
  classIds: string[];
  submittedAt: string | null;
  reviewedAt: string | null;
  note: string | null;
};

export type Result = Attempt & { code: string; name: Json; letter: string; term: Term; year: string };

export type CourseNames = Record<string, Json>;
