import os

AWS_REGION: str = os.environ.get("AWS_REGION", "us-east-1")
AWS_PROFILE: str | None = os.environ.get("AWS_PROFILE") or None

ENVIRONMENTS: dict[str, str] = {
    "dev": "dev-ntf-email-templates",
    "qa": "qa-ntf-email-templates",
    "staging": "staging-ntf-email-templates",
    "prod": "prod-ntf-email-templates",
}

READ_ONLY_ENVS: set[str] = {"prod"}


def table_name_for(env: str) -> str:
    try:
        return ENVIRONMENTS[env]
    except KeyError as exc:
        raise ValueError(f"Unknown environment: {env}") from exc


def is_read_only(env: str) -> bool:
    return env in READ_ONLY_ENVS
