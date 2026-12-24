// Runs the Supabase CLI for the linked development project.
//   node scripts/supabase.mjs push [--yes | --dry-run]
//   node scripts/supabase.mjs types
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { assertDevelopmentProject, loadEnv } from "./lib/env.mjs";

const TYPES_FILE = new URL("../src/lib/supabase/database.types.ts", import.meta.url);

// With SUPABASE_ACCESS_TOKEN in .env.local, signing in to another account on this computer changes nothing here.
loadEnv();
assertDevelopmentProject();

function run(args, stdout) {
  const cli = fileURLToPath(new URL("../node_modules/supabase/dist/supabase.js", import.meta.url));
  const { status, stdout: output } = spawnSync(process.execPath, [cli, ...args], {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    stdio: ["inherit", stdout, "inherit"],
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (status !== 0) process.exit(status ?? 1);
  return output;
}

const [command, ...rest] = process.argv.slice(2);
if (command === "push") {
  run(["db", "push", "--remote", ...rest], "inherit");
} else if (command === "types") {
  // Written only when it worked, so a failed run keeps the old file.
  const types = run(["gen", "types", "--remote", "--schema", "public"], "pipe");
  if (!types.includes("export type Database")) throw new Error("Stopped: the CLI did not return types.");
  writeFileSync(TYPES_FILE, types);
} else {
  console.error("Use: node scripts/supabase.mjs push | types");
  process.exit(1);
}
