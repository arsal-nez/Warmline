"""Scaffold smoke test: the package imports and the verified deps are present."""


def test_package_imports() -> None:
    import agents

    assert agents.__name__ == "agents"


def test_core_dependencies_importable() -> None:
    import bedrock_agentcore  # noqa: F401
    import boto3  # noqa: F401
    import strands  # noqa: F401
