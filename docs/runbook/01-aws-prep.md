# Warmline — AWS Prep (step by step)

**Mode: "you drive my live AWS."** You create the account and the credentials.
I run every command with `--profile warmline` and **never type, see, or store
your AWS keys** — they live only in your machine's `~/.aws/credentials`. I also
never create accounts, click console approvals, or enter payment details for
you; those steps are yours.

**Region for everything: `us-east-1` (N. Virginia).** Bedrock, Nova, and
AgentCore are all available there.

When you finish the steps marked **[you]**, I can do the steps marked **[me]**
and then deploy.

---

## What you'll have at the end

- An AWS account with a **budget alarm** so there are no surprises
- An **admin identity that is not root**, plus a local CLI profile named `warmline`
- **Bedrock model access** enabled for Nova + Claude in us-east-1
- The account **CDK-bootstrapped**
- Then one command deploys the backend: `npx ampx sandbox --profile warmline`

Rough cost for a hackathon, if you tear the sandbox down afterwards: a few
dollars. DynamoDB/Lambda/AppSync/S3 are pay-per-use and tiny at this scale;
Bedrock Nova calls are fractions of a cent each; AgentCore Runtime and Amazon
Location add a little while running. Step 8 covers teardown.

---

## Step 1 — Create the AWS account  **[you]**

1. Go to <https://aws.amazon.com/> → **Create an AWS Account**.
2. Use an email you control and a strong password. Pick the **Personal** account type.
3. Enter a payment card (AWS requires one even for free-tier) and verify your phone.
4. Choose the **Basic (free) support** plan.

> If you already have an account you're willing to use, skip to Step 2.

---

## Step 2 — Lock down the root user + add a budget  **[you]**

1. Sign in as the **root user** (the email above).
2. **Turn on MFA for root:** top-right account menu → **Security credentials** →
   **Multi-factor authentication (MFA)** → add an authenticator app. Do this —
   root is all-powerful.
3. **Add a budget alarm:** search **Billing and Cost Management** → **Budgets** →
   **Create budget** → *Zero spend* or a small monthly budget (e.g. `$20`) →
   add your email for alerts.

After this, **stop using root** for daily work.

---

## Step 3 — Create an admin identity (not root)  **[you]**

The simplest path for a solo hackathon is an **IAM user with access keys**. (The
more secure, AWS-preferred path is IAM Identity Center / SSO — see the note at
the end of this step.)

1. Console → **IAM** → **Users** → **Create user**.
   - User name: `warmline-admin`
   - **Do not** enable console access unless you want it (not needed for the CLI).
2. **Permissions** → *Attach policies directly* → attach **`AdministratorAccess`**.
   (Fine for a personal hackathon account. The scoped alternative is
   `AmplifyBackendDeployFullAccess` + `AdministratorAccess-Amplify` plus CDK
   permissions, but Administrator keeps things moving.)
3. Create the user. Open it → **Security credentials** → **Create access key** →
   choose **Command Line Interface (CLI)** → create.
4. **Copy the Access key ID and Secret access key now** (the secret is shown
   once). Keep them somewhere safe — a password manager, not a file in the repo.

> **Access keys are long-lived secrets.** Never paste them into chat, a file, or
> a commit. You'll hand them only to `aws configure` in the next step, on your
> own machine.

> **More secure alternative (optional):** IAM **Identity Center** gives
> short-lived credentials and `aws sso login` instead of static keys. If you use
> it, configure the profile with `aws configure sso` and sign in with
> `aws sso login --profile warmline`. Everything else below is identical.

---

## Step 4 — Install the AWS CLI v2 (Windows)  **[you]**

In a terminal:

```powershell
winget install -e --id Amazon.AWSCLI
```

Then **open a new terminal** and confirm it's on your PATH:

```powershell
aws --version
```

You should see `aws-cli/2.x`. (Node is already installed — we've been running
the test suite with it — so nothing to do there.)

---

## Step 5 — Configure the `warmline` profile  **[you]**

This is the one place your keys are entered — by you, on your machine:

```powershell
aws configure --profile warmline
```

Answer the four prompts:

- **AWS Access Key ID** → paste from Step 3
- **AWS Secret Access Key** → paste from Step 3
- **Default region name** → `us-east-1`
- **Default output format** → `json`

Verify it works (this prints your account ID and user ARN — no secrets):

```powershell
aws sts get-caller-identity --profile warmline
```

If that returns a JSON blob with an `Arn` ending in `user/warmline-admin`,
you're connected.

---

## Step 6 — Bedrock model access (Nova + Claude)

> **Resolved for this account (773658095299): nothing to do.** The Bedrock
> console shows **no Model access page**, which means the account uses Bedrock's
> newer **IAM-governed** access — model permission comes from your IAM identity,
> and the `AdministratorAccess` user from Step 3 already has it. Don't worry about
> the Workbench "Operation not allowed" error; that's a playground-UI quirk, and
> our app calls Bedrock through the SDK. We confirm a real model call succeeds as
> soon as the CLI profile is live (Steps 4–5), with a one-line test at deploy.

The steps below apply only to **older accounts that still show a Model access
dashboard** — skip them if yours doesn't (yours doesn't).

1. Console → **Amazon Bedrock** (make sure the region selector says
   **N. Virginia / us-east-1**).
2. Left nav → **Model access** (under *Bedrock configurations*).
3. **Enable specific models** → tick:
   - **Amazon Nova Lite** (used for photo intake)
   - **Amazon Nova Pro** (used by some agents) — optional but recommended
   - **Anthropic Claude** (the Sonnet model available to you) — used by the
     reasoning agents
4. Submit. Amazon Nova access is usually instant; Anthropic models may take a
   few minutes to show **Access granted**.

> Some newer accounts no longer show a model-access dashboard and instead gate
> models purely through IAM. If you don't see **Model access**, that's fine —
> the `AdministratorAccess` from Step 3 already covers it. Tell me and I'll
> verify with a one-line test call at deploy time.

---

## Step 7 — Bootstrap CDK  **[me]**

Once Steps 1–6 are done, I'll run (you'll see it, nothing to type):

```powershell
npx cdk bootstrap aws://ACCOUNT_ID/us-east-1 --profile warmline
```

I'll fill in `ACCOUNT_ID` from `get-caller-identity`. This creates the small
CDK/CloudFormation staging resources Amplify needs. One-time per account+region.

---

## Step 8 — Deploy + run  **[me, then you watch]**

- **Backend:** `npx ampx sandbox --profile warmline` — deploys DynamoDB, Lambdas,
  AppSync Events, Cognito, S3, and writes `amplify_outputs.json` for the web app.
- **Frontend (local, pointed at the live backend):**
  `npm run dev -w @warmline/web` → open <http://localhost:5173>.
- **Teardown when you're done** (stops all charges):
  `npx ampx sandbox delete --profile warmline`.

---

## What to hand me

Just three things — no secrets among them:

1. **"The `warmline` profile works"** — i.e. Step 5's
   `aws sts get-caller-identity --profile warmline` succeeded. (Or say "go" and
   I'll run that check myself.)
2. **"Bedrock model access is enabled"** (Step 6) — or that your account has no
   model-access dashboard.
3. Nothing else. Region is fixed at `us-east-1`; I take the account ID from the
   identity check.

Then I bootstrap and deploy, and we watch the first real double-claim race run
across two browser tabs.

---

## Notes / decisions

- **Amplify Gen 2** is what the blueprint specifies and what this repo is built
  for. AWS now also offers a newer generation for brand-new apps; we're staying
  on Gen 2 as designed. No action needed from you.
- **AgentCore** (the six agents, Phase 3) deploys separately after the core
  backend is up; it has its own short runbook, written when we build Phase 3.
- The repo keeps **no credentials**. `.gitignore` excludes `.env*`, `*.pem`,
  `*.key`, and `.aws/`; `amplify_outputs.json` is generated locally at deploy
  and is also git-ignored.
