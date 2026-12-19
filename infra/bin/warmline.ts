/**
 * Standalone CDK app used to synthesize and verify the Warmline infrastructure
 * constructs offline (no AWS credentials needed). The same constructs are also
 * wired into the Amplify Gen 2 backend for the real deploy.
 */
import { App, Stack } from "aws-cdk-lib";
import { WarmlineTable } from "../lib/table.js";

const app = new App();
const stack = new Stack(app, "WarmlineInfra");

new WarmlineTable(stack, "WarmlineData");

app.synth();
