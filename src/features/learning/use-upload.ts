"use client";

import { extensionOf, MAX_FILE_BYTES } from "@/lib/files/file-types";

import { requestUpload } from "./actions";
import type { LearningError } from "./schemas";

type Uploaded = { ok: true; uploadId: string } | { ok: false; code: LearningError };

/** Sends a file straight to private storage. The server checks it again before anything uses it. */
export async function uploadFile(
  file: File,
  bucket: "materials" | "submissions" | "leave-letters" | "theses",
  targetId: string,
): Promise<Uploaded> {
  const extension = extensionOf(file.name);
  if (!extension) return { ok: false, code: "file_type" };
  if (file.size === 0 || file.size > MAX_FILE_BYTES) return { ok: false, code: "file_size" };

  const started = await requestUpload({ bucket, targetId, extension });
  if (!started.ok) return started;
  const { url, contentType, uploadId } = started.ticket;
  try {
    const response = await fetch(url, { method: "PUT", headers: { "content-type": contentType }, body: file });
    return response.ok ? { ok: true, uploadId } : { ok: false, code: "upload_failed" };
  } catch {
    return { ok: false, code: "upload_failed" };
  }
}
