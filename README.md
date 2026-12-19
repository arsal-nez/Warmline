# Warmline

> Turn donated blankets and jackets into routed deliveries — tonight.

A volunteer group collects donated blankets and jackets at a few drop-off
points, and nearby shelters need them tonight. **Warmline** turns that pile into
routed deliveries: it shows what each collection point holds, what nearby
shelters have asked for, and which pickups volunteers have claimed — one shared,
live view across four roles, where every change reaches everyone in under a
second.

The hard part is not the UI. It is keeping a shared, fast-changing stock count
**honest** when many people act on it at once, from phones with patchy signal,
while physical reality keeps drifting from the database.

## The one rule

> There is a single source of truth (DynamoDB), and **nothing writes to it
> directly**. Every change — human or agent — goes through an AWS Lambda that
> uses a conditional or transactional write. **Agents propose; the guard
> disposes.**

## Roles

- **Collection point** — log what you hold, with a photo; an intake agent reads
  it into counted items you confirm.
- **Shelter** — post what you need and how urgently; change it anytime, even
  while a runner is on the way.
- **Runner** — see open runs, claim one, get an optimized route, confirm each
  handoff with a photo + geofence check. Works offline, reconciles on reconnect.
- **Organizer** — a live dashboard of stock, unmet need weighted by urgency,
  runs in progress, and an audit log of every stock change.

## Architecture

Amplify Gen 2 (CDK underneath) is the backbone; a raw-CDK escape hatch in
`amplify/backend.ts` adds the pieces Amplify does not model natively (AppSync
Events, the Stream→Steward trigger, Amazon Location, the AgentCore Gateway
targets, and EventBridge/SNS/SES). Six Strands agents run on Amazon Bedrock
AgentCore and reach the backend **only** as MCP tools through the Gateway, so
they never hold DynamoDB credentials.

See [`docs/superpowers/specs/2026-12-20-warmline-design.md`](docs/superpowers/specs/2026-12-20-warmline-design.md)
for the full design and [`docs/superpowers/plans/2026-12-20-warmline.md`](docs/superpowers/plans/2026-12-20-warmline.md)
for the implementation plan.

## Repository layout

```
amplify/        Amplify Gen 2 backend (Cognito, data, functions) + raw-CDK escape hatch
infra/          raw CDK constructs imported by amplify/backend.ts
packages/
  shared/       domain types, key schema, event shapes
  lambdas/      the ONLY writers (guarded conditional/transactional writes) + agent tools
agents/         Python Strands agents on Bedrock AgentCore
web/            React PWA (Vite + aws-amplify), four role views, offline-first
scripts/        seed + ops scripts
docs/           design, plan, runbook, security notes
```

## Developing

```bash
npm install          # workspaces: packages/*, web
npm run typecheck    # tsc --noEmit across the repo
npm test             # vitest (unit + DynamoDB-Local race/transaction tests)
```

The race and transaction tests run against the real **DynamoDB Local** image
via testcontainers, so **Docker must be running** for those. Unit tests that do
not touch DynamoDB run without Docker.

## Deploying

Warmline is serverless and pay-per-use; demo-scale cost is near zero. Deployment
is **gated on your AWS account**. Follow the runbook in
[`docs/runbook/`](docs/runbook/): create the account, enable Bedrock model
access + AgentCore + Amazon Location in **us-east-1**, install the AWS CLI + CDK,
authenticate a profile, then deploy.

## Status

Under active construction — see the implementation plan for phase checkpoints.
