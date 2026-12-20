"""Warmline's six Strands agents on Amazon Bedrock AgentCore.

The agents only ever *propose*; every state change lands through the backend
write-gate (guarded tools), so the agents never hold DynamoDB credentials.
"""

__all__: list[str] = []
