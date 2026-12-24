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
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
