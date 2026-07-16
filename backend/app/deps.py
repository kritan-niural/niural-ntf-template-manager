from functools import lru_cache

import boto3
from fastapi import HTTPException

from app.config import AWS_PROFILE, AWS_REGION, ENVIRONMENTS, table_name_for


@lru_cache(maxsize=1)
def _session() -> boto3.Session:
    if AWS_PROFILE:
        return boto3.Session(profile_name=AWS_PROFILE, region_name=AWS_REGION)
    return boto3.Session(region_name=AWS_REGION)


@lru_cache(maxsize=1)
def get_resource():
    return _session().resource("dynamodb")


@lru_cache(maxsize=8)
def get_table(env: str):
    if env not in ENVIRONMENTS:
        raise HTTPException(status_code=404, detail=f"Unknown environment: {env}")
    return get_resource().Table(table_name_for(env))
