import "server-only";

import { SEED_FILES, SEED_FOLDER } from "@/lib/demo/learning";
import { samplePdf } from "@/lib/demo/sample-pdf";
import { createServiceSupabase } from "@/lib/supabase/service";

type StoredFile = { bucket: string; path: string };
/** Storage removes at most this many files in one request. */
const REMOVE_AT_ONCE = 500;

/** Puts the sample files in place. Does nothing when they are already there. */
export async function ensureSeedFiles(): Promise<boolean> {
  const { storage } = createServiceSupabase();
  const results = await Promise.all(
    Object.values(SEED_FILES).map(async ({ bucket, path, title }) => {
      const { data: isThere } = await storage.from(bucket).exists(path);
      if (isThere) return true;
      const { error } = await storage
        .from(bucket)
        .upload(path, samplePdf(title), { contentType: "application/pdf", upsert: true });
      if (error) console.error("Could not store a sample file:", path, error.message);
      return !error;
    }),
  );
  return results.every(Boolean);
}

/** Files that visitors uploaded since the last Reset. */
export async function listVisitorFiles(): Promise<StoredFile[]> {
  const { data, error } = await createServiceSupabase().from("file_uploads").select("bucket, path").eq("is_demo", true);
  if (error) throw new Error(`Could not read the uploads: ${error.code}`);
  return data;
}

/** Never touches the sample files. A failure is logged, because the new demo data is already in place. */
export async function removeFiles(files: readonly StoredFile[]): Promise<void> {
  const { storage } = createServiceSupabase();
  const own = files.filter(({ path }) => !path.startsWith(SEED_FOLDER));
  for (const bucket of new Set(own.map((file) => file.bucket))) {
    const paths = own.filter((file) => file.bucket === bucket).map(({ path }) => path);
    for (let start = 0; start < paths.length; start += REMOVE_AT_ONCE) {
      const { error } = await storage.from(bucket).remove(paths.slice(start, start + REMOVE_AT_ONCE));
      if (error) console.error("Could not remove old files:", bucket, error.message);
    }
  }
}
