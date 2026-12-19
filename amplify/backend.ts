import { defineBackend } from "@aws-amplify/backend";
import { WarmlineEventsApi } from "../infra/lib/events-api.js";
import { WarmlineHttpApi } from "../infra/lib/http-api.js";
import { WarmlinePhotos } from "../infra/lib/photos-bucket.js";
import { WarmlineTable } from "../infra/lib/table.js";
import { auth } from "./auth/resource.js";
import { claimBundleFn } from "./functions/claim-bundle/resource.js";
import { claimRunFn } from "./functions/claim-run/resource.js";
import { presignedUploadFn } from "./functions/presigned-upload/resource.js";

/**
 * Warmline backend. Amplify Gen 2 provides Cognito (auth) and the deploy
 * pipeline; the single table, the HTTP API, and everything else are raw CDK in
 * this escape-hatch stack. Both human and agent writes reach DynamoDB only
 * through the guarded Lambdas fronted by the HTTP API.
 */
const backend = defineBackend({
  auth,
  claimBundleFn,
  claimRunFn,
  presignedUploadFn,
});

const stack = backend.createStack("warmline-core");

// Single source of truth.
const data = new WarmlineTable(stack, "WarmlineData");

// Private photo bucket (presigned uploads).
const photos = new WarmlinePhotos(stack, "WarmlinePhotos");
photos.bucket.grantPut(backend.presignedUploadFn.resources.lambda);
photos.bucket.grantRead(backend.presignedUploadFn.resources.lambda);
backend.presignedUploadFn.addEnvironment("PHOTOS_BUCKET", photos.bucket.bucketName);

// Serverless WebSockets for live updates.
const events = new WarmlineEventsApi(stack, "WarmlineEvents", {
  userPoolId: backend.auth.resources.userPool.userPoolId,
  region: stack.region,
});

// The guarded writers get least-privilege table access + the table name, plus
// the Events endpoint/key so they can broadcast changes.
const writers = [backend.claimBundleFn, backend.claimRunFn];
for (const fn of writers) {
  data.table.grantReadWriteData(fn.resources.lambda);
  fn.addEnvironment("TABLE", data.table.tableName);
  fn.addEnvironment("EVENTS_API_HTTP_ENDPOINT", events.httpEndpoint);
  fn.addEnvironment("EVENTS_API_KEY", events.apiKey);
}

// Authenticated HTTP surface for the write path.
const api = new WarmlineHttpApi(stack, "WarmlineApi", {
  userPool: backend.auth.resources.userPool,
  userPoolClient: backend.auth.resources.userPoolClient,
  routes: {
    "POST /claim-bundle": backend.claimBundleFn.resources.lambda,
    "POST /claim-run": backend.claimRunFn.resources.lambda,
    "POST /presigned-upload": backend.presignedUploadFn.resources.lambda,
  },
});

backend.addOutput({
  custom: {
    apiUrl: api.url,
    tableName: data.table.tableName,
    region: stack.region,
    eventsHttpEndpoint: events.httpEndpoint,
    eventsRealtimeEndpoint: events.realtimeEndpoint,
    eventsApiKey: events.apiKey,
    photosBucket: photos.bucket.bucketName,
  },
});
