/**
 * The intake proposer now lives in @warmline/lambdas so the Amplify function and
 * the local dev server share one implementation. Re-exported here so existing dev
 * imports (and tests) keep working unchanged.
 */
export {
  parseDonationText,
  proposeIntakeText,
  type ProposeTextDeps as ProposeDeps,
  type ProposeTextResult as ProposeResult,
} from "@warmline/lambdas";
