"""Bedrock model bindings, resolved from the environment.

Model IDs are env-driven because the exact IDs available in an account vary
(Nova vs Nova 2, Claude cross-region inference profiles with dated suffixes).
The deploy confirms the real IDs via `aws bedrock list-foundation-models` and
sets BEDROCK_INTAKE_MODEL / BEDROCK_REASONING_MODEL. Construction is lazy — no
AWS call happens until an agent is invoked.
"""

import os

from strands.models import BedrockModel

# Fallbacks are syntactically valid placeholders; the deploy overrides them.
DEFAULT_INTAKE_MODEL = "amazon.nova-pro-v1:0"
DEFAULT_REASONING_MODEL = "us.anthropic.claude-sonnet-4-5-v1:0"


def intake_model() -> BedrockModel:
    """Amazon Nova — multimodal, used by the Intake specialist."""
    return BedrockModel(
        model_id=os.environ.get("BEDROCK_INTAKE_MODEL", DEFAULT_INTAKE_MODEL),
    )


def reasoning_model() -> BedrockModel:
    """Claude — used by the reasoning specialists and the dispatcher."""
    return BedrockModel(
        model_id=os.environ.get("BEDROCK_REASONING_MODEL", DEFAULT_REASONING_MODEL),
    )
