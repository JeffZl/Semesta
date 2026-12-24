import { getDemoState, replaceDemoData } from "@/features/demo/service";
import { isCronRequest } from "@/lib/cron";
import { env } from "@/lib/env";

export const maxDuration = 60;

/** Runs every night at 02:00 in Jakarta (19:00 UTC), and keeps the period that was chosen last. */
export async function GET(request: Request) {
  if (!isCronRequest(request.headers.get("authorization"), env.cronSecret())) {
    return Response.json({ code: "not_allowed" }, { status: 401 });
  }
  const { period } = await getDemoState();
  const result = await replaceDemoData(period);
  return result.ok ? Response.json({ period }) : Response.json({ code: result.code }, { status: 500 });
}
