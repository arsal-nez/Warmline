import { defineBackend } from "@aws-amplify/backend";
import { PolicyStatement } from "aws-cdk-lib/aws-iam";
import { WarmlineEventsApi } from "../infra/lib/events-api.js";
import { WarmlineHttpApi } from "../infra/lib/http-api.js";
import { WarmlinePhotos } from "../infra/lib/photos-bucket.js";
import { WarmlineTable } from "../infra/lib/table.js";
import { auth } from "./auth/resource.js";
import { claimBundleFn } from "./functions/claim-bundle/resource.js";
import { claimRunFn } from "./functions/claim-run/resource.js";
import { confirmIntakeFn } from "./functions/confirm-intake/resource.js";
import { deliverBundleFn } from "./functions/deliver-bundle/resource.js";
import { postNeedFn } from "./functions/post-need/resource.js";
import { presignedUploadFn } from "./functions/presigned-upload/resource.js";
import { proposeIntakeFn } from "./functions/propose-intake/resource.js";
import { updateNeedFn } from "./functions/update-need/resource.js";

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
  confirmIntakeFn,
  deliverBundleFn,
  postNeedFn,
  presignedUploadFn,
  proposeIntakeFn,
  updateNeedFn,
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
// the Events endpoint/key so they can broadcast changes. Every mutation path —
// claims, the delivery close-out, intake, and the needs lifecycle — goes through
// this set, so each reaches DynamoDB only via its guarded Lambda.
const writers = [
  backend.claimBundleFn,
  backend.claimRunFn,
  backend.confirmIntakeFn,
  backend.deliverBundleFn,
  backend.postNeedFn,
  backend.updateNeedFn,
];
for (const fn of writers) {
  data.table.grantReadWriteData(fn.resources.lambda);
  fn.addEnvironment("TABLE", data.table.tableName);
  fn.addEnvironment("EVENTS_API_HTTP_ENDPOINT", events.httpEndpoint);
  fn.addEnvironment("EVENTS_API_KEY", events.apiKey);
}

// The intake proposer calls Bedrock (Nova) to turn a donation description into
// counted items; it writes nothing (confirm-intake is the writer) and falls back
// to a local parser if the model is unavailable. Least-privilege: InvokeModel only.
backend.proposeIntakeFn.addEnvironment("BEDROCK_INTAKE_MODEL", "amazon.nova-lite-v1:0");
backend.proposeIntakeFn.resources.lambda.addToRolePolicy(
  new PolicyStatement({
    actions: ["bedrock:InvokeModel"],
    resources: [
      `arn:aws:bedrock:${stack.region}::foundation-model/amazon.nova-lite-v1:0`,
    ],
  }),
);

// Authenticated HTTP surface for the write path.
const api = new WarmlineHttpApi(stack, "WarmlineApi", {
  userPool: backend.auth.resources.userPool,
  userPoolClient: backend.auth.resources.userPoolClient,
  routes: {
    "POST /claim-bundle": backend.claimBundleFn.resources.lambda,
    "POST /claim-run": backend.claimRunFn.resources.lambda,
    "POST /confirm-intake": backend.confirmIntakeFn.resources.lambda,
    "POST /deliver-bundle": backend.deliverBundleFn.resources.lambda,
    "POST /post-need": backend.postNeedFn.resources.lambda,
    "POST /propose-intake": backend.proposeIntakeFn.resources.lambda,
    "POST /update-need": backend.updateNeedFn.resources.lambda,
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
