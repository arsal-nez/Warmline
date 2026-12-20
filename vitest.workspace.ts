import { defineWorkspace } from "vitest/config";

export default defineWorkspace([
  {
    test: {
      name: "node",
      include: ["packages/**/test/**/*.test.ts", "dev/test/**/*.test.ts"],
      environment: "node",
      // Race/transaction tests spin up a DynamoDB Local container.
      testTimeout: 60_000,
      hookTimeout: 120_000,
    },
  },
  {
    extends: "./web/vite.config.ts",
    test: {
      name: "web",
      root: "./web",
      include: ["test/**/*.test.{ts,tsx}"],
      environment: "jsdom",
      globals: true,
      setupFiles: ["./test/setup.ts"],
    },
  },
]);
