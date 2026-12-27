import { existsSync, readFileSync } from "node:fs";

/** Loads .env.local for scripts and tests. Values already set in the shell win. */
export function loadEnv() {
  const file = new URL("../../.env.local", import.meta.url);
  if (existsSync(file)) process.loadEnvFile(file);
}

/** Loads the live project's values from their own file, and makes sure they are not the development ones. */
export function loadLiveEnv() {
  const file = new URL("../../.env.live.local", import.meta.url);
  if (!existsSync(file)) throw new Error("Stopped: .env.live.local does not exist. Copy .env.example to it and fill it in.");
  process.loadEnvFile(file);
  if (isDevelopmentProject()) throw new Error("Stopped: .env.live.local points to the development project.");
}

export function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing. Copy .env.example to .env.local and fill it in.`);
  return value;
}

/** True when the Supabase URL is the linked project, which is always the development one. */
export function isDevelopmentProject() {
  const file = new URL("../../supabase/.temp/project-ref", import.meta.url);
  if (!existsSync(file)) return false;
  const ref = readFileSync(file, "utf8").trim();
  return ref !== "" && requireEnv("NEXT_PUBLIC_SUPABASE_URL") === `https://${ref}.supabase.co`;
}

/** Tests write and delete rows, so they only run against the linked project, never another one. */
export function assertDevelopmentProject() {
  if (!isDevelopmentProject()) {
    throw new Error("Stopped: NEXT_PUBLIC_SUPABASE_URL is not the linked development project.");
  }
}
