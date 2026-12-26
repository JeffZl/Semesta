import { z } from "zod";

import { fileLink } from "@/features/files/storage";
import { getProfile } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

const KINDS = z.enum(["material", "attachment", "submission", "leave", "guidance", "thesis", "internship", "activity"]);
const PRIVATE = { "cache-control": "private, no-store" };
const refuse = (code: "not_allowed" | "not_found", status: number) =>
  Response.json({ code }, { status, headers: PRIVATE });

/**
 * Opens a private file or a material's link. Row Level Security decides who can read the row, so for
 * everyone else the file does not exist.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  const parsed = KINDS.safeParse(kind);
  if (!parsed.success || !z.uuid().safeParse(id).success) return refuse("not_found", 404);
  if (!(await getProfile())) return refuse("not_allowed", 401);

  const link = await findLink(parsed.data, id);
  if (!link) return refuse("not_found", 404);
  return new Response(null, { status: 303, headers: { ...PRIVATE, location: link } });
}

async function findLink(kind: z.infer<typeof KINDS>, id: string): Promise<string | null> {
  const supabase = await createServerSupabase();

  if (kind === "material") {
    const { data } = await supabase.from("materials").select("title, file_path, url").eq("id", id).maybeSingle();
    if (!data) return null;
    // Counts the first time a student opens it. Opening still works when counting fails.
    const { error } = await supabase.rpc("record_material_view", { p_material_id: id });
    if (error) console.error("Could not record a material view:", error.message);
    return data.file_path ? fileLink("materials", data.file_path, data.title) : data.url;
  }
  if (kind === "attachment") {
    const { data } = await supabase.from("assignments").select("title, attachment_path").eq("id", id).maybeSingle();
    return data?.attachment_path ? fileLink("materials", data.attachment_path, data.title) : null;
  }
  if (kind === "leave") {
    const { data } = await supabase.from("leave_requests").select("file_path").eq("id", id).maybeSingle();
    return data ? fileLink("leave-letters", data.file_path, "Surat izin") : null;
  }
  if (kind === "guidance") {
    const { data } = await supabase.from("thesis_guidance_logs").select("file_path").eq("id", id).maybeSingle();
    return data?.file_path ? fileLink("theses", data.file_path, "Draf skripsi") : null;
  }
  if (kind === "activity") {
    const { data } = await supabase.from("activity_claims").select("title, file_path").eq("id", id).maybeSingle();
    return data ? fileLink("activity-proofs", data.file_path, data.title) : null;
  }
  if (kind === "internship") {
    const { data } = await supabase.from("internships").select("place, report_path").eq("id", id).maybeSingle();
    return data?.report_path ? fileLink("internships", data.report_path, `Laporan ${data.place}`) : null;
  }
  if (kind === "thesis") {
    const { data } = await supabase.from("theses").select("title, final_file_path").eq("id", id).maybeSingle();
    return data?.final_file_path ? fileLink("theses", data.final_file_path, data.title) : null;
  }
  const { data } = await supabase
    .from("submissions")
    .select("file_path, assignments(title)")
    .eq("id", id)
    .maybeSingle();
  return data ? fileLink("submissions", data.file_path, data.assignments.title) : null;
}
