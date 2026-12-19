import { defineFunction } from "@aws-amplify/backend";

export const claimBundleFn = defineFunction({
  name: "claim-bundle",
  entry: "./handler.ts",
  timeoutSeconds: 15,
  memoryMB: 256,
});
