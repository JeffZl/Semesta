import { getOwnStudentId } from "@/features/records/queries";
import { getProfile } from "@/lib/auth/session";
import { CARD_WINDOW_SECONDS, createCardCode } from "@/lib/card/card-code";
import { env } from "@/lib/env";
import { createServerSupabase } from "@/lib/supabase/server";

const answer = (body: object, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "private, no-store" } });

/** The address in the QR code of the signed-in student's own card, for this minute. */
export async function GET(request: Request) {
  const profile = await getProfile();
  if (!profile) return answer({ code: "not_allowed" }, 401);
  const studentId = profile.role === "student" ? await getOwnStudentId(profile.id) : null;
  if (!studentId) return answer({ code: "not_allowed" }, 403);
  // One of the first steps of a new student. The code matters more, so a failure here is not shown.
  await (await createServerSupabase()).rpc("record_card_opening");
  const now = new Date();
  // The secret of the attendance codes. "card" is part of what is signed, so the two can never be swapped.
  const { code, endsAt } = createCardCode(studentId, now, env.attendanceQrSecret());
  return answer({
    address: `${new URL(request.url).origin}/card/${code}`,
    endsIn: endsAt - now.getTime(),
    duration: CARD_WINDOW_SECONDS * 1000,
  });
}
