import { search } from "@/features/search/queries";
import { MAX_QUERY_LENGTH, MIN_QUERY_LENGTH } from "@/features/search/types";
import { getProfile } from "@/lib/auth/session";

const headers = { "cache-control": "private, no-store" };

/** Results for the search window. A route instead of an action, so a newer letter can cancel an older request. */
export async function GET(request: Request) {
  const profile = await getProfile();
  if (!profile) return Response.json({ code: "not_allowed" }, { status: 401, headers });
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, MAX_QUERY_LENGTH);
  const results = query.length < MIN_QUERY_LENGTH ? [] : await search(profile.role, query);
  return Response.json({ results }, { headers });
}
