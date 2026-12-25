import { z } from "zod";

import { getLiveVersion } from "@/features/discussions/queries";
import { LIVE_KINDS } from "@/features/discussions/schemas";
import { getProfile } from "@/lib/auth/session";

const answer = (body: { version: string } | { code: string }, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "private, no-store" } });

/** Whether an open discussion or conversation has changed. Never any text, only a mark that differs. */
export async function GET(_request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  const profile = await getProfile();
  if (!profile) return answer({ code: "not_allowed" }, 401);
  if (profile.role !== "student" && profile.role !== "lecturer") return answer({ code: "not_allowed" }, 403);
  const known = z.enum(LIVE_KINDS).safeParse(kind);
  if (!known.success || (known.data !== "inbox" && !z.uuid().safeParse(id).success)) {
    return answer({ code: "not_found" }, 404);
  }
  try {
    const version = await getLiveVersion(known.data, known.data === "inbox" ? null : id);
    return version === null ? answer({ code: "not_found" }, 404) : answer({ version });
  } catch {
    return answer({ code: "unavailable" }, 503);
  }
}
