"""The six specialists coordinated by a dispatcher (agents-as-tools pattern).

Dispatcher reads an event, calls the right specialists, and returns one coherent
plan. Specialists are passed to the dispatcher as tools. Every stock change goes
through the guarded claim tools only — the agents propose, the backend disposes.
"""

from strands import Agent

from .matching import matching
from .models import intake_model, reasoning_model
from .tools import claim_bundle, claim_run

intake = Agent(
    name="intake",
    model=intake_model(),
    system_prompt=(
        "Read a donation photo. Output structured, counted, condition-tagged "
        "items as JSON. Never invent counts — omit anything you cannot clearly see."
    ),
)

routing = Agent(
    name="routing",
    model=reasoning_model(),
    system_prompt=(
        "Build the shortest multi-stop pickup and delivery run across the "
        "assigned stops. Return the ordered sequence of stops."
    ),
)

steward = Agent(
    name="steward",
    model=reasoning_model(),
    tools=[claim_bundle],
    system_prompt=(
        "Detect digital/physical drift and ghost stock. Propose idempotent "
        "corrections, keyed by event id, through guarded tools only — never "
        "touch state directly."
    ),
)

comms = Agent(
    name="comms",
    model=reasoning_model(),
    system_prompt="Draft short, warm, clear shelter and volunteer messages.",
)

dispatcher = Agent(
    name="dispatcher",
    model=reasoning_model(),
    tools=[intake, matching, routing, steward, comms, claim_bundle, claim_run],
    system_prompt=(
        "You coordinate a winter-relief logistics system. Read the event, call "
        "the right specialists, and return one coherent plan. All stock changes "
        "go through the guarded claim tools only."
    ),
)


def _message_text(result: object) -> str:
    """Pull plain text out of a Strands AgentResult (or anything str-able)."""
    message = getattr(result, "message", result)
    if isinstance(message, dict):
        parts = message.get("content", [])
        text = "".join(
            part.get("text", "") for part in parts if isinstance(part, dict)
        )
        return text or str(message)
    return str(message)


def handle_event(event: dict, dispatcher_agent: Agent | None = None) -> str:
    """Hand an event to the dispatcher and return its plan as text."""
    agent = dispatcher_agent or dispatcher
    result = agent(f"New event: {event}. Decide and act.")
    return _message_text(result)
