import { defineFunction } from "@aws-amplify/backend";

export const deliverBundleFn = defineFunction({
  name: "deliver-bundle",
  entry: "./handler.ts",
  timeoutSeconds: 15,
  memoryMB: 256,
});
