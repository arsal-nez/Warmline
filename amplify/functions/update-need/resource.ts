import { defineFunction } from "@aws-amplify/backend";

export const updateNeedFn = defineFunction({
  name: "update-need",
  entry: "./handler.ts",
  timeoutSeconds: 15,
  memoryMB: 256,
});
