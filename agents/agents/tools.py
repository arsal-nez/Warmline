"""Guarded tools — the agents' only path to state.

Each tool wraps a backend Lambda (the single writer), which enforces the
optimistic-concurrency guards. The agents never hold DynamoDB credentials: they
propose, and the backend referees. Here the call is a direct boto3
``lambda.invoke``; in production the same JSON contract is reached through
AgentCore Gateway as an MCP tool.
"""

import json
import os

import boto3
from strands import tool


def _lambda_client():
    return boto3.client("lambda", region_name=os.environ.get("AWS_REGION", "us-east-1"))


def _invoke(fn_name: str, payload: dict) -> dict:
    """Invoke a backend Lambda and return its JSON body verbatim."""
    resp = _lambda_client().invoke(
        FunctionName=fn_name,
        Payload=json.dumps(payload).encode("utf-8"),
    )
    raw = resp["Payload"].read()
    return json.loads(raw) if raw else {}


@tool
def claim_bundle(
    point_id: str,
    bundle_id: str,
    run_id: str,
    volunteer_id: str,
    expected_version: int,
) -> dict:
    """Claim one available bundle for a run.

    The backend referees the race with a conditional write — only one claimant
    wins. Returns ``{"ok": true, "bundle": ...}`` on success or
    ``{"ok": false, "reason": "ALREADY_CLAIMED"}`` if someone else won.
    """
    return _invoke(
        os.environ["WARMLINE_CLAIM_BUNDLE_FN"],
        {
            "pointId": point_id,
            "bundleId": bundle_id,
            "runId": run_id,
            "volunteerId": volunteer_id,
            "expectedVersion": expected_version,
        },
    )


@tool
def claim_run(run_id: str, volunteer_id: str, bundles: list[dict]) -> dict:
    """Claim several bundles for a run atomically.

    ``bundles`` is a list of ``{"pointId","bundleId","expectedVersion"}``. The
    backend uses a single transaction — all bundles reserve together or none do.
    Returns ``{"ok": true}`` or ``{"ok": false, "reason": "RUN_CONFLICT", ...}``.
    """
    return _invoke(
        os.environ["WARMLINE_CLAIM_RUN_FN"],
        {"runId": run_id, "volunteerId": volunteer_id, "bundles": bundles},
    )
