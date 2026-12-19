import { defineAuth } from "@aws-amplify/backend";

/**
 * Cognito user pool. Email sign-in, and the four Warmline roles as groups.
 * A user's group selects which role view they see and gates which Lambdas
 * they may call.
 */
export const auth = defineAuth({
  loginWith: {
    email: true,
  },
  groups: ["collection", "shelter", "runner", "organizer"],
});
