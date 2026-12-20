import { defineFunction } from "@aws-amplify/backend";

export const postNeedFn = defineFunction({
  name: "post-need",
  entry: "./handler.ts",
  timeoutSeconds: 15,
  memoryMB: 256,
});
