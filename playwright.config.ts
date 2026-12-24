import { defineConfig } from "@playwright/test";

import { assertDevelopmentProject, loadEnv } from "./scripts/lib/env.mjs";

// The tests sign in and change a demo password, so they never run against the live project.
loadEnv();
assertDevelopmentProject();

// The same port as `pnpm dev`, because Next.js runs only one dev server per project.
const PORT = 3000;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  workers: 4,
  forbidOnly: Boolean(process.env.CI),
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "id-ID",
    timezoneId: "Asia/Jakarta",
    trace: "retain-on-failure",
  },
  // Who may open which page does not depend on the screen, so access.spec and demo.spec run once, on desktop.
  projects: [
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    {
      name: "phone",
      dependencies: ["setup"],
      testIgnore: /(access|demo)\.spec/,
      use: { viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true },
    },
    {
      name: "tablet-portrait",
      dependencies: ["setup"],
      testIgnore: /(access|demo)\.spec/,
      use: { viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true },
    },
    {
      name: "tablet-landscape",
      dependencies: ["setup"],
      testIgnore: /(access|demo)\.spec/,
      use: { viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true },
    },
    { name: "desktop", dependencies: ["setup"], use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: `pnpm exec next dev --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
