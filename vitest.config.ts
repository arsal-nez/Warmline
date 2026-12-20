import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/**/test/**/*.test.ts"],
    environment: "node",
    // Race/transaction tests spin up a DynamoDB Local container; give them room.
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
