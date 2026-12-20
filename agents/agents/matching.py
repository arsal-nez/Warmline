"""The Matching specialist: needs → stock under a fair-allocation policy.

This module owns the matching agent and its prompt. The fair-share scoring
(HP3) and semantic need/stock embedding (HP4) are layered on here in later
tasks; for now the agent reasons from the prompt, and every allocation it
decides is carried out through the guarded claim tools.
"""

from strands import Agent

from .models import reasoning_model

MATCHING_PROMPT = (
    "Match shelter needs to available stock. Apply fair-share: weigh urgency "
    "(weather, overnight temperature), shelter size, current coverage, and "
    "distance. Respect per-shelter caps. Never allocate greedily. Explain every "
    "allocation with its reasons, and carry out each one only through the "
    "guarded claim tools."
)


def build_matching() -> Agent:
    return Agent(name="matching", model=reasoning_model(), system_prompt=MATCHING_PROMPT)


matching = build_matching()
