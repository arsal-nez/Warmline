"""The dispatcher coordinates five specialists via the agents-as-tools pattern.

Model calls are not made here — construction is offline, and handle_event is
driven with a fake dispatcher — so the test pins structure and wiring, not
Bedrock output.
"""

from types import SimpleNamespace
from unittest.mock import MagicMock

import agents.brain as brain


def test_dispatcher_wires_specialists_and_guarded_tools():
    names = set(brain.dispatcher.tool_names)
    assert {"intake", "matching", "routing", "steward", "comms"} <= names
    assert {"claim_bundle", "claim_run"} <= names


def test_every_specialist_has_a_system_prompt():
    for agent in (
        brain.intake,
        brain.matching,
        brain.routing,
        brain.steward,
        brain.comms,
    ):
        assert agent.system_prompt and len(agent.system_prompt) > 10


def test_handle_event_returns_a_plan_string():
    fake = MagicMock()
    fake.return_value = SimpleNamespace(
        message={"role": "assistant", "content": [{"text": "Plan: claim bundle b1."}]},
    )

    out = brain.handle_event({"type": "BUNDLE_ADDED", "bundleId": "b1"}, dispatcher_agent=fake)

    assert isinstance(out, str)
    assert "Plan: claim bundle b1." in out
    # The event was handed to the dispatcher in the prompt.
    prompt = fake.call_args.args[0]
    assert "BUNDLE_ADDED" in prompt
