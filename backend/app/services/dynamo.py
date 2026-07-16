from datetime import datetime, timezone
from decimal import Decimal
from typing import Any

from boto3.dynamodb.conditions import Attr, Key
from botocore.exceptions import ClientError
from fastapi import HTTPException

from app.config import is_read_only
from app.constants import EMAIL_TEMPLATE_SK_PREFIX, ORG_PK
from app.deps import get_table
from app.models import (
    CreateUpdateEmailTemplateRequestModel,
    DbEmailContentTemplateModel,
    EmailTemplateResponseModel,
    InPlaceUpdateRequestModel,
)


def _guard_write(env: str) -> None:
    if is_read_only(env):
        raise HTTPException(
            status_code=403,
            detail=f"Environment '{env}' is read-only; writes are disabled.",
        )


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().split(".")[0]


def _make_sk(keyword: str, version: str) -> str:
    return f"{EMAIL_TEMPLATE_SK_PREFIX}#{keyword}#{version}"


def _to_dynamo(value: Any) -> Any:
    """Pydantic dict → DynamoDB-safe dict. Strips None and converts floats → Decimal."""
    if isinstance(value, dict):
        return {k: _to_dynamo(v) for k, v in value.items() if v is not None}
    if isinstance(value, list):
        return [_to_dynamo(v) for v in value]
    if isinstance(value, float):
        return Decimal(str(value))
    return value


def _from_dynamo(value: Any) -> Any:
    """Inverse of _to_dynamo for parsing: Decimal → int/float."""
    if isinstance(value, dict):
        return {k: _from_dynamo(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_from_dynamo(v) for v in value]
    if isinstance(value, Decimal):
        return int(value) if value == value.to_integral_value() else float(value)
    return value


def _query_all(table, **kwargs) -> list[dict]:
    """Run a query, following LastEvaluatedKey pagination to exhaustion."""
    items: list[dict] = []
    while True:
        resp = table.query(**kwargs)
        items.extend(resp.get("Items", []))
        lek = resp.get("LastEvaluatedKey")
        if not lek:
            break
        kwargs["ExclusiveStartKey"] = lek
    return items


def _query_pk(
    env: str,
    *,
    keyword: str | None = None,
    version: str | None = None,
    include_deleted: bool = False,
) -> list[DbEmailContentTemplateModel]:
    table = get_table(env)
    pk_cond = Key("PK").eq(ORG_PK)
    if version and keyword:
        sk_cond = Key("SK").eq(_make_sk(keyword, version))
    elif keyword:
        sk_cond = Key("SK").begins_with(f"{EMAIL_TEMPLATE_SK_PREFIX}#{keyword}")
    else:
        sk_cond = Key("SK").begins_with(f"{EMAIL_TEMPLATE_SK_PREFIX}#")
    key_cond = pk_cond & sk_cond

    kwargs: dict[str, Any] = {
        "KeyConditionExpression": key_cond,
        "ScanIndexForward": False,
    }
    if not include_deleted:
        kwargs["FilterExpression"] = Attr("deleted_date").not_exists()

    items = _query_all(table, **kwargs)
    return [DbEmailContentTemplateModel(**_from_dynamo(i)) for i in items]


def list_templates_grouped(
    env: str, *, keyword: str | None = None, include_deleted: bool = False
) -> list[EmailTemplateResponseModel]:
    rows = _query_pk(env, keyword=keyword, include_deleted=include_deleted)
    by_keyword: dict[str, EmailTemplateResponseModel] = {}
    for db in rows:
        resp = EmailTemplateResponseModel.from_db_model(db)
        if resp.keyword not in by_keyword:
            by_keyword[resp.keyword] = resp
        else:
            head = by_keyword[resp.keyword]
            if head.previous_versions is None:
                head.previous_versions = []
            head.previous_versions.append(resp.version)
    return list(by_keyword.values())


def get_template(
    env: str, keyword: str, version: str | None = None, *, include_deleted: bool = False
) -> EmailTemplateResponseModel:
    rows = _query_pk(env, keyword=keyword, version=version, include_deleted=include_deleted)
    if not rows:
        raise HTTPException(
            status_code=404,
            detail=f"Template not found: keyword={keyword} version={version}",
        )
    head = EmailTemplateResponseModel.from_db_model(rows[0])
    if version is None and len(rows) > 1:
        head.previous_versions = [r.version for r in rows[1:]]
    return head


def create_revision(
    env: str, request: CreateUpdateEmailTemplateRequestModel
) -> EmailTemplateResponseModel:
    _guard_write(env)
    table = get_table(env)
    now = _now_iso()
    version = now
    db = DbEmailContentTemplateModel(
        PK=ORG_PK,
        SK=_make_sk(request.keyword, version),
        keyword=request.keyword,
        version=version,
        subject=request.subject,
        blocks=request.blocks,
        variables=request.variables,
        bg_image=request.bg_image,
        illustration=request.illustration,
        brand_id=request.brand_id,
        description=request.description,
        created_date=now,
        updated_date=now,
    )
    table.put_item(Item=_to_dynamo(db.model_dump()))
    return EmailTemplateResponseModel.from_db_model(db)


def update_in_place(
    env: str, keyword: str, version: str, request: InPlaceUpdateRequestModel
) -> EmailTemplateResponseModel:
    _guard_write(env)
    table = get_table(env)
    sk = _make_sk(keyword, version)
    existing = table.get_item(Key={"PK": ORG_PK, "SK": sk}).get("Item")
    if not existing:
        raise HTTPException(status_code=404, detail=f"Template not found: {sk}")
    db_existing = DbEmailContentTemplateModel(**_from_dynamo(existing))
    if db_existing.deleted_date:
        raise HTTPException(status_code=409, detail="Cannot edit a soft-deleted template; restore first.")

    now = _now_iso()
    updated = db_existing.model_copy(
        update={
            "subject": request.subject,
            "blocks": request.blocks,
            "variables": request.variables,
            "bg_image": request.bg_image,
            "illustration": request.illustration,
            "brand_id": request.brand_id,
            "description": request.description,
            "updated_date": now,
        }
    )
    table.put_item(Item=_to_dynamo(updated.model_dump()))
    return EmailTemplateResponseModel.from_db_model(updated)


def soft_delete(env: str, keyword: str, version: str) -> None:
    _guard_write(env)
    table = get_table(env)
    sk = _make_sk(keyword, version)
    # ConditionExpression prevents update_item's upsert behavior from creating a
    # phantom item when the SK doesn't exist (or was deleted concurrently).
    try:
        table.update_item(
            Key={"PK": ORG_PK, "SK": sk},
            UpdateExpression="SET deleted_date = :d",
            ConditionExpression=Attr("PK").exists(),
            ExpressionAttributeValues={":d": _now_iso()},
        )
    except ClientError as exc:
        if exc.response["Error"]["Code"] == "ConditionalCheckFailedException":
            raise HTTPException(status_code=404, detail=f"Template not found: {sk}")
        raise


def hard_delete(env: str, keyword: str, version: str) -> None:
    _guard_write(env)
    table = get_table(env)
    sk = _make_sk(keyword, version)
    table.delete_item(Key={"PK": ORG_PK, "SK": sk})


def restore(env: str, keyword: str, version: str) -> EmailTemplateResponseModel:
    _guard_write(env)
    table = get_table(env)
    sk = _make_sk(keyword, version)
    # Single round-trip: ALL_NEW returns the restored item, and the
    # ConditionExpression both 404s on missing items and prevents the upsert
    # from creating a phantom item.
    try:
        resp = table.update_item(
            Key={"PK": ORG_PK, "SK": sk},
            UpdateExpression="REMOVE deleted_date",
            ConditionExpression=Attr("PK").exists(),
            ReturnValues="ALL_NEW",
        )
    except ClientError as exc:
        if exc.response["Error"]["Code"] == "ConditionalCheckFailedException":
            raise HTTPException(status_code=404, detail=f"Template not found: {sk}")
        raise
    return EmailTemplateResponseModel.from_db_model(
        DbEmailContentTemplateModel(**_from_dynamo(resp["Attributes"]))
    )
