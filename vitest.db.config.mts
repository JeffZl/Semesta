import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/db/**/*.test.ts"],
    globalSetup: ["tests/db/global-setup.ts"],
    // The files share one database, and a Reset in one would remove the demo rows of another.
    fileParallelism: false,
    environment: "node",
    // The connection to the cloud can stall for a while. A slow query is stopped by the database itself, after 8 seconds.
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
