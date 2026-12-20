import { defineFunction } from "@aws-amplify/backend";

export const proposeIntakeFn = defineFunction({
  name: "propose-intake",
  entry: "./handler.ts",
  timeoutSeconds: 30,
  memoryMB: 256,
});
