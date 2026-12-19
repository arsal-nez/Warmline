# Warmline — Design

_Design doc for the Amazon Winter hackathon build of "Blanket Run" / Warmline._
_Date: 2026-12-20 · Source of truth: `blanket-run.mdx` blueprint._

## 1. Intent and the why

A volunteer group collects donated blankets and jackets at a few drop-off
points; nearby shelters need them tonight. **Warmline** turns that pile into
routed deliveries on one shared, live view across four roles — collection
point, shelter, runner, organizer — where every change reaches everyone in
under a second.

The hard problem is **not the UI**. It is keeping a shared, fast-changing
stock count honest when many people act on it at once, from phones with patchy
signal, while physical reality keeps drifting from the database. The whole
design turns on one invariant:

> **There is a single source of truth (DynamoDB), and nothing writes to it
> directly. Every change — human or agent — goes through a Lambda that uses a
> conditional or transactional write. Agents propose; the guard disposes.**

**Why now:** this is a hackathon submission that must be *demoable* and
*honest about how field logistics actually break*. It has to show correctness
reasoning under concurrency, not just wiring services together. Being able to
see it run and tell a true story matters as much as the architecture.

## 2. Goals, non-goals, anti-goals

**Goals**
- Four role-based views on one live data source; sub-second propagation.
- A single DynamoDB table as the source of truth; Lambda the only writer.
- Implement **every** part of the blueprint, including all six "hard parts."
- Six Strands agents on real Bedrock (Nova + Claude), hosted on AgentCore,
  reaching the backend only through guarded Lambda tools via the Gateway (MCP).
- Offline-first PWA with optimistic UI; server-side conditional writes as the
  referee.
- Correctness under concurrency proven by tests (real double-claim races).
- Be vigilant on bugs and vulnerabilities throughout.

**Non-goals**
- Payments, donor accounts, or money movement of any kind.
- Native mobile apps (the PWA is installable; that is enough).
- Multi-tenant / multi-city scale-out beyond what demo-scale needs.

**Anti-goals (these would make it a failure even if it "works")**
- An agent or a race corrupting the stock count. The guard must make this
  impossible, not merely unlikely.
- A write path that bypasses the Lambda gate (e.g. the frontend or an agent
  holding DynamoDB credentials).
- Secrets in the repo, in logs, or in URLs. Over-broad IAM.
- Silent failures: a swallowed conditional-check error that looks like success.

## 3. Constraints

- **AWS account:** none yet. The user creates it (I will not create accounts or
  enter credentials). Region **us-east-1**.
- **Deploy:** the user installs AWS CLI + CDK and authenticates a profile; I run
  the deploy commands. I never type credentials or approve console prompts.
- **Bedrock/AgentCore/Location:** must be enabled in the user's account before
  the agent + routing paths run live. Model IDs and the Strands/AgentCore APIs
  move fast — **verify against current docs at build time**, do not trust the
  blueprint's literal IDs (`strands-agents>=1.25`,
  `bedrock-agentcore[strands-agents]>=1.2`, `@aws-sdk/*` v3, `aws-cdk-lib` v2).
- Everything serverless, pay-per-use; demo-scale cost near zero.
- Local verification only until the account exists: type-checks, unit tests,
  DynamoDB Local race tests, `cdk synth` / Amplify sandbox where feasible.

## 4. Approaches considered

The user handed me the "how" (live AWS, Amplify Gen 2, real Bedrock), so the
stack is fixed. The remaining real choice was **how Amplify, CDK, and AgentCore
fit together**:

1. **Standalone CDK stack + separate frontend** (blueprint's literal
   `lib/blanket-run-stack.ts`). Rejected: duplicates what Amplify Gen 2 already
   gives (auth, data, hosting, offline-first) and the user chose Amplify Gen 2.
2. **Pure Amplify Gen 2, no raw CDK.** Rejected: Amplify does not natively model
   the AppSync Events API, the Stream→Steward trigger, Location resources, the
   AgentCore Gateway targets, or EventBridge/SNS/SES.
3. **Chosen — Amplify Gen 2 as the backbone, raw CDK escape-hatch in
   `backend.ts`.** Amplify Gen 2 is CDK underneath; `defineBackend` exposes the
   underlying constructs, so I add the non-native pieces as raw CDK there. One
   IaC story, no duplication, and the blueprint's standalone stack folds in.

Agents run as a **single AgentCore Runtime app** hosting the Dispatcher
(agents-as-tools pattern), with short-lived Swarms for hard reallocations; the
Gateway exposes each guarded Lambda as an MCP tool so agents never hold
DynamoDB credentials.

## 5. The how, as decided

**Repo:** `github.com/arsal-nez/Warmline`, npm workspaces monorepo. Commit and
push after every meaningful change (user requirement).

```
Warmline/
├─ amplify/                 # Amplify Gen 2 backend (CDK underneath)
│  ├─ backend.ts            # defineBackend + raw-CDK escape hatch
│  ├─ auth/resource.ts      # Cognito: 4 role groups
│  ├─ data/resource.ts      # single-table DynamoDB (+ GSI, streams, TTL)
│  └─ functions/…           # function definitions wired to the backend
├─ infra/                   # raw CDK constructs imported by backend.ts
│  └─ lib/ (events-api, steward-trigger, location, agentcore-gateway, notify)
├─ packages/
│  ├─ shared/               # TS types: entities, key schema, event shapes
│  └─ lambdas/              # the ONLY writers + agent tools
│     ├─ src/handlers/ (claim-bundle, claim-run, steward, intake-confirm,
│     │                  post-need, update-need, reserve, handoff,
│     │                  presigned-upload, publish, agent-invoke)
│     ├─ src/lib/ (ddb, publish, ledger, idempotency, geofence, embeddings)
│     └─ test/             # vitest; DynamoDB Local race/transaction tests
├─ agents/                  # Python Strands agents on AgentCore
│  ├─ pyproject.toml
│  ├─ agents/ (tools.py, brain.py, swarm.py, fairness.py, matching.py, deploy.py)
│  └─ tests/               # pytest
├─ web/                     # React PWA (Vite + aws-amplify)
│  ├─ src/views/ (collection, shelter, runner, organizer)
│  ├─ src/hooks/ (useBundles, useNeeds, useRuns, useOffline)
│  ├─ public/ (manifest.webmanifest, service worker, icons)
│  └─ …
├─ docs/
│  ├─ superpowers/specs/2026-12-20-warmline-design.md   # this doc
│  └─ runbook/ (01-aws-account, 02-bedrock-agentcore, 03-deploy, 04-demo)
└─ package.json / README.md
```

**Data model (single table, GSI `gsi1`, `version` drives every conditional
write):**

| Entity | PK | SK | Key attrs |
|---|---|---|---|
| Collection point | `POINT#id` | `META` | name, geo |
| Inventory bundle | `POINT#id` | `BUNDLE#id` | type, count, condition, `version`, claimStatus |
| Shelter | `SHELTER#id` | `META` | name, geo, geofence |
| Need | `SHELTER#id` | `NEED#id` | type, qty, urgency, `version`, status |
| Run | `RUN#id` | `META` | runner, status, stops |
| Reservation | `RUN#id` | `RESV#bundleId` | ttl, state |
| Ledger event | `LEDGER#date` | `EVT#ts#id` | delta, actor, eventId |

**Claim lifecycle:** `Available → Reserved (conditional write) → InTransit
(pick up) → Delivered (handoff + geofence)`; `Reserved → Available` on TTL
expiry / shelter cancel; `Available → Available` when the Steward reconciles
ghost stock. Every transition is a conditional write **and** a ledger event; a
stale actor's write fails and is reconciled.

**The six hard parts → implementation:**
- **HP0 double-claim:** conditional `UpdateItem` guarded on
  `attribute_not_exists(claimedBy) AND version = :expected AND claimStatus =
  AVAILABLE`; multi-bundle via `TransactWriteItems` + `ClientRequestToken`
  idempotency. Proven with concurrent race tests.
- **HP1 need changes mid-route:** versioned needs; claim places a **soft
  reservation** with TTL, not a hard deduction; Location geofence + runner ETA
  define a commitment window; change-before-entry → reroute (swarm),
  change-after → hold + redirect surplus.
- **HP2 ghost inventory / custody:** event-sourced ledger from DynamoDB
  Streams; Steward reconciles running count vs. physical confirmations; each
  correction idempotent keyed by `eventID`; custody = chain of signed handoff
  events.
- **HP3 fair allocation:** Matching agent runs a fair-share policy (urgency ×
  cold-boost × coverage-gap × distance × per-shelter cap), not greedy; organizer
  override; decisions + reasons logged.
- **HP4 messy donations / fuzzy needs:** Intake agent (Nova multimodal) →
  structured counted condition-tagged items; semantic matching via Bedrock
  embeddings so "warm things for kids" finds "children's fleece blankets."
- **HP5 offline-first:** Amplify offline data + optimistic UI; claims/confirms
  queue locally, sync on reconnect; server conditional writes are the referee;
  divergence surfaced as "this bundle was taken while you were offline."

## 6. Security & vulnerability posture (explicit, per user request)

- **Single write gate:** frontend and agents never hold DynamoDB credentials;
  all writes go through Lambda. Agents reach Lambdas only as MCP tools via the
  AgentCore Gateway with least-privilege identity.
- **AuthZ:** Cognito groups map to roles; every Lambda checks the caller's
  group and that the caller owns the entity they mutate (a runner can only act
  on their own run; a shelter only on its own needs).
- **Input validation:** every handler validates/parses input (zod) before any
  DDB call; reject unknown fields; clamp counts/quantities to sane ranges.
- **No silent failures:** `ConditionalCheckFailedException` and
  `TransactionCanceledException` are handled as explicit, typed outcomes, never
  swallowed; everything else rethrows.
- **S3 uploads:** presigned PUT, content-type + size limits, per-user key
  prefix, bucket private, no public ACLs, CORS locked to the app origin (not
  `*`) for deploy.
- **Secrets:** none in repo; `.env.example` only; Powertools structured logs
  scrub PII; no personal data in URLs/query strings.
- **IAM:** least privilege per function (grant only the table/bucket actions
  each needs). CDK nag / review before deploy.
- **Idempotency:** Powertools idempotency on mutating handlers; ledger dedupe on
  `eventID`.
- **Prompt-injection:** agent inputs (photos, free-text needs) are untrusted;
  agents can only act through guarded tools, so a malicious caption cannot move
  stock except through a write the guard still validates.

## 7. Testing & verification strategy

- **Unit:** every Lambda handler (vitest), every agent policy (pytest).
- **Concurrency:** real race tests against **DynamoDB Local** — N parallel
  claims on one bundle, assert exactly one wins; transactional multi-claim
  rollback; idempotent retry.
- **Ledger:** replay a shard twice, assert no double-count.
- **Fairness:** property-style tests on the allocation score.
- **Frontend:** component tests for optimistic claim + rollback.
- **Pre-deploy:** `tsc --noEmit`, `cdk synth` / Amplify sandbox, lint.
- **TDD** where there is behavior to test (claims, ledger, fairness, reserve).

## 8. Build phasing (walking skeleton first, then depth)

Mirrors the blueprint's hour-by-hour plan as ordered phases; a working system
at every checkpoint:

1. Skeleton + HP0: single table (streams on), Cognito, first Lambda, AppSync
   Events, PWA shell. **Checkpoint: two tabs race to claim one bundle, exactly
   one wins, live.**
2. Intake + inventory: S3 presigned uploads, Intake agent (Nova), collection +
   shelter views, needs posting.
3. Agents + routing: Strands agents on AgentCore, Lambda tools via Gateway
   (MCP), Matching + Routing, real multi-stop run with Location Optimize
   Waypoints.
4. Hard parts: reservations+TTL+geofence reroute (HP1), ledger + Steward (HP2),
   fair allocation (HP3), offline-first optimistic UI (HP5).
5. Dashboard + ship: organizer dashboard, AgentCore Observability, seed demo
   data, Amplify Hosting deploy, record demo (race, reroute, reconciliation).

## 9. Left to the builder

- Exact current model IDs for Nova + Claude in us-east-1, and the current
  Strands / `bedrock-agentcore` API surface — verified at build time.
- Final allocation weights (tunable; sensible defaults shipped).
- Map/geo styling details and icon set for the PWA.
- Seed demo dataset contents (realistic but fabricated).

## 10. Deployment prerequisites (user-owned, in the runbook)

1. Create an AWS account (billing + MFA). _User does this._
2. Enable Bedrock model access for the chosen Nova + Claude models in us-east-1.
3. Confirm Bedrock AgentCore + Amazon Location availability in us-east-1.
4. Install AWS CLI v2 + Node CDK; configure a named profile (SSO or IAM Identity
   Center recommended). _User authenticates; I never enter credentials._
5. Then I drive: Amplify deploy, `cdk` for escape-hatch constructs,
   `agentcore configure && agentcore launch`, seed, and the live demo.
