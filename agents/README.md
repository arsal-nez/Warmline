# Warmline agents

The six Strands specialists that watch Warmline and *propose* actions —
**Dispatcher, Intake, Matching, Routing, Steward, Comms** — running on Amazon
Bedrock AgentCore. Agents never touch DynamoDB directly: every state change goes
through the backend write-gate as a **guarded tool** (a Lambda behind AgentCore
Gateway MCP), so the single-writer invariant and optimistic-concurrency guards
always hold. "Agents propose; the guard disposes."

## Layout

- `agents/` — the package
  - `tools.py` — guarded tools (claim_bundle, optimize_route, …)
  - `brain.py` / `matching.py` — the specialists + the dispatcher
  - `swarm.py` — the reallocation swarm (HP3)
  - `routing.py` — Amazon Location waypoint optimization
  - `deploy.py` — the AgentCore Runtime entrypoint
- `tests/` — hermetic unit tests (Bedrock + boto3 mocked)

## Develop

```bash
py -m venv .venv
.venv/Scripts/python -m pip install -e ".[dev]"
.venv/Scripts/python -m pytest
```

## Deploy (after AWS enablement)

Uses the AgentCore CLI (`npm i -g @aws/agentcore`):

```bash
agentcore configure -e agents/deploy.py
agentcore launch -r us-east-1
```

Model IDs and backend Lambda names come from the environment — see
`.env.example`. Nothing here holds AWS credentials.
