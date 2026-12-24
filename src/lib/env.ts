import "server-only";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

/** Read when used, so a build works without secrets. */
export const env = {
  supabaseUrl: () => required("NEXT_PUBLIC_SUPABASE_URL"),
  supabasePublishableKey: () => required("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
  supabaseSecretKey: () => required("SUPABASE_SECRET_KEY"),
  demoAccountPassword: () => required("DEMO_ACCOUNT_PASSWORD"),
  attendanceQrSecret: () => required("ATTENDANCE_QR_SECRET"),
  /** Undefined until the nightly job is set up. */
  cronSecret: () => process.env.CRON_SECRET,
  isDemoMode: () => process.env.DEMO_MODE === "true",
};
