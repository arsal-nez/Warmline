import { defineBackend } from "@aws-amplify/backend";
import { WarmlineHttpApi } from "../infra/lib/http-api.js";
import { WarmlineTable } from "../infra/lib/table.js";
import { auth } from "./auth/resource.js";
import { claimBundleFn } from "./functions/claim-bundle/resource.js";
import { claimRunFn } from "./functions/claim-run/resource.js";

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
});

const stack = backend.createStack("warmline-core");

// Single source of truth.
const data = new WarmlineTable(stack, "WarmlineData");

// The guarded writers get least-privilege table access + the table name.
const writers = [backend.claimBundleFn, backend.claimRunFn];
for (const fn of writers) {
  data.table.grantReadWriteData(fn.resources.lambda);
  fn.addEnvironment("TABLE", data.table.tableName);
}

// Authenticated HTTP surface for the write path.
const api = new WarmlineHttpApi(stack, "WarmlineApi", {
  userPool: backend.auth.resources.userPool,
  userPoolClient: backend.auth.resources.userPoolClient,
  routes: {
    "POST /claim-bundle": backend.claimBundleFn.resources.lambda,
    "POST /claim-run": backend.claimRunFn.resources.lambda,
  },
});

backend.addOutput({
  custom: {
    apiUrl: api.url,
    tableName: data.table.tableName,
    region: stack.region,
  },
});
