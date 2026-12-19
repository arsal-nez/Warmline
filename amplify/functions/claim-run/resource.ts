import { defineFunction } from "@aws-amplify/backend";

export const claimRunFn = defineFunction({
  name: "claim-run",
  entry: "./handler.ts",
  timeoutSeconds: 15,
  memoryMB: 256,
});
