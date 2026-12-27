import { defineConfig } from "@playwright/test";

import { assertDevelopmentProject, loadEnv } from "./scripts/lib/env.mjs";

// The tests sign in and change a demo password, so they only run against the linked project. The website uses it too: refill the demo data afterwards.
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
  // An upload makes several trips to the cloud, and the first one also waits for the page to compile.
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "id-ID",
    timezoneId: "Asia/Jakarta",
    trace: "retain-on-failure",
  },
  // demo.spec replaces the demo data, so it runs alone and first. Every other test then starts from fresh data.
  // Who may open which page does not depend on the screen, and neither do the service worker and push messages,
  // so access.spec and device.spec run once, on desktop.
  projects: [
    { name: "setup", testMatch: /.*\.setup\.ts/ },
    { name: "demo-data", dependencies: ["setup"], testMatch: /demo\.spec/ },
    {
      name: "phone",
      dependencies: ["demo-data"],
      testIgnore: /(access|demo|device)\.spec/,
      use: { viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true },
    },
    {
      name: "tablet-portrait",
      dependencies: ["demo-data"],
      testIgnore: /(access|demo|device)\.spec/,
      use: { viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true },
    },
    {
      name: "tablet-landscape",
      dependencies: ["demo-data"],
      testIgnore: /(access|demo|device)\.spec/,
      use: { viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true },
    },
    {
      name: "desktop",
      dependencies: ["demo-data"],
      testIgnore: /demo\.spec/,
      use: { viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    command: `pnpm exec next dev --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
