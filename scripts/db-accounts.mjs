// Creates the demo logins and the owner login. Safe to run twice: it repairs what is there.
// Uses the development project, or the live one with --live.
import { createClient } from "@supabase/supabase-js";

import DEMO_ACCOUNTS from "../src/lib/demo/accounts.json" with { type: "json" };
import { loadEnv, loadLiveEnv, requireEnv } from "./lib/env.mjs";

const OWNER = { email: "owner@example.com", role: "admin", fullName: "Pemilik Semesta" };
const MIN_PASSWORD = 12;

const isLive = process.argv.includes("--live");
if (isLive) loadLiveEnv();
else loadEnv();
console.log(`Project: ${isLive ? "live" : "development"} (${new URL(requireEnv("NEXT_PUBLIC_SUPABASE_URL")).host})`);

const demoPassword = requireEnv("DEMO_ACCOUNT_PASSWORD");
const ownerPassword = requireEnv("OWNER_PASSWORD");
checkPasswords();

const supabase = createClient(requireEnv("NEXT_PUBLIC_SUPABASE_URL"), requireEnv("SUPABASE_SECRET_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false },
});

const users = await listUsers();
for (const account of DEMO_ACCOUNTS) await ensure({ ...account, password: demoPassword, isDemoAccount: true });
await ensure({ ...OWNER, password: ownerPassword, isOwner: true });

function checkPasswords() {
  const problems = [];
  if (demoPassword.length < MIN_PASSWORD)
    problems.push(`DEMO_ACCOUNT_PASSWORD is shorter than ${MIN_PASSWORD} characters`);
  if (ownerPassword.length < MIN_PASSWORD) problems.push(`OWNER_PASSWORD is shorter than ${MIN_PASSWORD} characters`);
  if (demoPassword === ownerPassword) problems.push("OWNER_PASSWORD is the same as DEMO_ACCOUNT_PASSWORD");
  if (problems.length === 0) return;

  // Only a warning: everything behind these logins is made-up demo data.
  console.warn(`Weak passwords:\n${problems.map((problem) => `- ${problem}`).join("\n")}\n`);
}

async function listUsers() {
  const found = new Map();
  for (let page = 1; ; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    for (const user of data.users) found.set(user.email, user);
    if (data.users.length < 1000) return found;
  }
}

async function ensure({ email, password, role, fullName, isOwner = false, isDemoAccount = false }) {
  const { data: profile, error: readError } = await supabase
    .from("profiles")
    .select("auth_user_id")
    .eq("email", email)
    .maybeSingle();
  if (readError) throw readError;

  // A visitor could have changed the login email, so the profile's link is checked first.
  const existingId = profile?.auth_user_id ?? users.get(email)?.id;
  const login = { email, password, email_confirm: true };
  const { data, error } = existingId
    ? await supabase.auth.admin.updateUserById(existingId, login)
    : await supabase.auth.admin.createUser(login);
  if (error) throw new Error(`${email}: ${error.message}`);

  const { error: writeError } = await supabase.from("profiles").upsert(
    {
      auth_user_id: data.user.id,
      email,
      role,
      full_name: fullName,
      is_owner: isOwner,
      is_demo_account: isDemoAccount,
      is_demo: false,
    },
    { onConflict: "email" },
  );
  if (writeError) throw new Error(`${email}: ${writeError.message}`);
  console.log(`${existingId ? "Updated" : "Created"} ${email} (${role})`);
}
