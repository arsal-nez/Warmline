/**
 * Standalone CDK app used to synthesize and verify the Warmline infrastructure
 * constructs offline (no AWS credentials needed). The same constructs are also
 * wired into the Amplify Gen 2 backend for the real deploy.
 */
import { App, Stack } from "aws-cdk-lib";
import { WarmlineEventsApi } from "../lib/events-api.js";
import { WarmlinePhotos } from "../lib/photos-bucket.js";
import { WarmlineTable } from "../lib/table.js";

const app = new App();
const stack = new Stack(app, "WarmlineInfra");

new WarmlineTable(stack, "WarmlineData");
new WarmlinePhotos(stack, "WarmlinePhotos");

// Placeholder identity values: the standalone app exists only to synth-verify
// the constructs offline; the real user pool is wired in amplify/backend.ts.
new WarmlineEventsApi(stack, "WarmlineEvents", {
  userPoolId: "us-east-1_PLACEHOLDER",
  region: "us-east-1",
});

app.synth();
