"""Shared test fixtures for the Warmline agents package.

Tests never call AWS: Bedrock model calls and boto3 Lambda/Location clients are
mocked. This keeps the suite hermetic and fast, like the TypeScript side's use
of DynamoDB Local.
"""

import os

import pytest


@pytest.fixture(autouse=True)
def _agent_env(monkeypatch: pytest.MonkeyPatch) -> None:
    """Deterministic env so tools build the same payloads every run."""
    monkeypatch.setenv("AWS_REGION", "us-east-1")
    monkeypatch.setenv("WARMLINE_CLAIM_BUNDLE_FN", "warmline-claim-bundle")
    monkeypatch.setenv("WARMLINE_ROUTE_CALCULATOR", "warmline-routes")
    os.environ.setdefault("BEDROCK_REASONING_MODEL", "us.anthropic.claude-sonnet-4-v1:0")
