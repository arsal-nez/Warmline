/**
 * Sign-in gateway. When a backend is configured this kicks off Cognito
 * hosted-UI sign-in; the real credential entry happens on Cognito, never here.
 */
export function SignIn() {
  async function startSignIn() {
    try {
      const { signInWithRedirect } = await import("aws-amplify/auth");
      await signInWithRedirect();
    } catch {
      // No hosted UI configured yet — surfaced after deploy.
    }
  }

  return (
    <section aria-labelledby="signin-title" className="signin">
      <h1 id="signin-title">Warmline</h1>
      <p className="muted">Sign in to see your role's live view.</p>
      <button type="button" onClick={startSignIn}>
        Sign in
      </button>
    </section>
  );
}
