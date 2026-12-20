"""Guarded tools forward exact payloads to the backend and return results verbatim.

The tools are the agents' only path to state: each wraps a backend Lambda (the
single writer). Here boto3 is mocked, so we assert the contract — function name
and payload — without touching AWS.
"""

import json
from unittest.mock import MagicMock

import agents.tools as tools


class _Body:
    def __init__(self, raw: bytes) -> None:
        self._raw = raw

    def read(self) -> bytes:
        return self._raw


def _lambda_returning(body: dict) -> tuple[MagicMock, dict]:
    captured: dict = {}
    client = MagicMock()

    def invoke(**kwargs):
        captured.update(kwargs)
        return {"Payload": _Body(json.dumps(body).encode("utf-8"))}

    client.invoke.side_effect = invoke
    return client, captured


def test_claim_bundle_forwards_payload_and_returns_verbatim(monkeypatch):
    body = {"ok": True, "bundle": {"bundleId": "b1", "claimStatus": "RESERVED"}}
    client, captured = _lambda_returning(body)
    monkeypatch.setattr(tools, "_lambda_client", lambda: client)
    monkeypatch.setenv("WARMLINE_CLAIM_BUNDLE_FN", "fn-claim-bundle")

    out = tools.claim_bundle(
        point_id="p1",
        bundle_id="b1",
        run_id="r1",
        volunteer_id="v1",
        expected_version=0,
    )

    assert out == body
    assert captured["FunctionName"] == "fn-claim-bundle"
    assert json.loads(captured["Payload"]) == {
        "pointId": "p1",
        "bundleId": "b1",
        "runId": "r1",
        "volunteerId": "v1",
        "expectedVersion": 0,
    }


def test_claim_run_forwards_bundles(monkeypatch):
    body = {"ok": True}
    client, captured = _lambda_returning(body)
    monkeypatch.setattr(tools, "_lambda_client", lambda: client)
    monkeypatch.setenv("WARMLINE_CLAIM_RUN_FN", "fn-claim-run")

    bundles = [{"pointId": "p1", "bundleId": "b1", "expectedVersion": 0}]
    out = tools.claim_run(run_id="r1", volunteer_id="v1", bundles=bundles)

    assert out == body
    assert captured["FunctionName"] == "fn-claim-run"
    assert json.loads(captured["Payload"]) == {
        "runId": "r1",
        "volunteerId": "v1",
        "bundles": bundles,
    }


def test_tools_are_registered_strands_tools():
    assert tools.claim_bundle.tool_name == "claim_bundle"
    assert tools.claim_run.tool_name == "claim_run"
    assert tools.claim_bundle.tool_spec is not None
