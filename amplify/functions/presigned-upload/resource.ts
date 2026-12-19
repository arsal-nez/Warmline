import { defineFunction } from "@aws-amplify/backend";

export const presignedUploadFn = defineFunction({
  name: "presigned-upload",
  entry: "./handler.ts",
  timeoutSeconds: 10,
  memoryMB: 256,
});
