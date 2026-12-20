import { defineFunction } from "@aws-amplify/backend";

export const confirmIntakeFn = defineFunction({
  name: "confirm-intake",
  entry: "./handler.ts",
  timeoutSeconds: 15,
  memoryMB: 256,
});
