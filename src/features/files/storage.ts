import "server-only";

import { removeFiles } from "@/features/demo/files";
import {
  downloadName,
  extensionOf,
  FILE_TYPES,
  hasSignature,
  MAX_FILE_BYTES,
  opensInBrowser,
  SIGNATURE_BYTES,
  type FileExtension,
} from "@/lib/files/file-types";
import { createServerSupabase } from "@/lib/supabase/server";
import { createServiceSupabase } from "@/lib/supabase/service";

export type Bucket =
  "materials" | "submissions" | "leave-letters" | "theses" | "internships" | "event-posters" | "activity-proofs";
export type UploadTicket = { uploadId: string; url: string; contentType: string };

/** Long enough to start a download, and too short to pass around. */
const LINK_SECONDS = 60;

/** The database decides whether this person may upload here. The link works for one file. */
export async function startUpload(
  bucket: Bucket,
  targetId: string,
  extension: FileExtension,
): Promise<{ ok: true; ticket: UploadTicket } | { ok: false; message: string }> {
  const supabase = await createServerSupabase();
  const started = await supabase.rpc("start_upload", {
    p_bucket: bucket,
    p_target_id: targetId,
    p_extension: extension,
  });
  const place = started.data?.[0];
  if (started.error || !place) return { ok: false, message: started.error?.message ?? "unavailable" };

  const { data, error } = await createServiceSupabase().storage.from(bucket).createSignedUploadUrl(place.path);
  if (error) return { ok: false, message: "unavailable" };
  return {
    ok: true,
    ticket: { uploadId: place.upload_id, url: data.signedUrl, contentType: FILE_TYPES[extension].mime },
  };
}

/** Looks at the stored file itself: its real size and how it starts. A wrong file is removed. */
export async function checkUpload(uploadId: string, profileId: string): Promise<"ok" | "upload_missing" | "file_type"> {
  const service = createServiceSupabase();
  const { data: upload } = await service
    .from("file_uploads")
    .select("bucket, path")
    .eq("id", uploadId)
    .eq("profile_id", profileId)
    .is("used_at", null)
    .maybeSingle();
  const extension = upload && extensionOf(upload.path);
  if (!upload || !extension) return "upload_missing";

  const files = service.storage.from(upload.bucket);
  const { data: link } = await files.createSignedUrl(upload.path, LINK_SECONDS);
  if (!link) return "upload_missing";
  const response = await fetch(link.signedUrl, {
    headers: { range: `bytes=0-${SIGNATURE_BYTES - 1}` },
    cache: "no-store",
  });
  if (!response.ok) return "upload_missing";
  // Storage sends only the bytes asked for.
  const start = new Uint8Array(await response.arrayBuffer());
  const { data: info } = await files.info(upload.path);

  const size = info?.size ?? 0;
  if (size <= 0 || size > MAX_FILE_BYTES || !hasSignature(start, extension)) {
    await removeFiles([upload]);
    return "file_type";
  }
  const { error } = await service.rpc("confirm_upload", { p_upload_id: uploadId });
  return error ? "upload_missing" : "ok";
}

/** A short link to a private file. Call only after Row Level Security let the person read its row. */
export async function fileLink(bucket: Bucket, path: string, title: string): Promise<string | null> {
  const extension = extensionOf(path);
  const { data, error } = await createServiceSupabase()
    .storage.from(bucket)
    .createSignedUrl(path, LINK_SECONDS, {
      download: opensInBrowser(extension) ? false : downloadName(title, extension ?? "bin"),
    });
  if (error) console.error("Could not make a file link:", error.message);
  return data?.signedUrl ?? null;
}

/** Removes a file that no row uses any more. */
export async function discardFile(bucket: Bucket, path: string | null): Promise<void> {
  if (path) await removeFiles([{ bucket, path }]);
}
