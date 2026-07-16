from typing import Iterable

from boto3.dynamodb.conditions import Key
from fastapi import HTTPException

from app.config import is_read_only
from app.constants import EMAIL_TEMPLATE_SK_PREFIX, ORG_PK
from app.deps import get_resource, get_table
from app.models import (
    DbEmailContentTemplateModel,
    MigrationApplyRequest,
    MigrationApplyResponse,
    MigrationApplyResultItem,
    MigrationPreviewItem,
    MigrationPreviewRequest,
    MigrationPreviewResponse,
)
from app.services.dynamo import _from_dynamo, _query_all, _to_dynamo


def _chunks(seq: list, n: int):
    for i in range(0, len(seq), n):
        yield seq[i : i + n]


def _scan_all(env: str) -> dict[str, dict]:
    """Return all raw items for the org PK as {SK: item_dict}. Includes soft-deleted."""
    table = get_table(env)
    items = _query_all(
        table,
        KeyConditionExpression=Key("PK").eq(ORG_PK)
        & Key("SK").begins_with(f"{EMAIL_TEMPLATE_SK_PREFIX}#"),
        ScanIndexForward=False,
    )
    return {it["SK"]: it for it in items}


def _batch_get(env: str, sks: list[str]) -> dict[str, dict]:
    """Fetch only the requested SKs via BatchGetItem (100-key chunks, retrying
    UnprocessedKeys) instead of scanning the whole table."""
    table = get_table(env)
    resource = get_resource()
    items: dict[str, dict] = {}
    for chunk in _chunks(list(dict.fromkeys(sks)), 100):
        keys = [{"PK": ORG_PK, "SK": sk} for sk in chunk]
        while keys:
            resp = resource.batch_get_item(RequestItems={table.name: {"Keys": keys}})
            for it in resp.get("Responses", {}).get(table.name, []):
                items[it["SK"]] = it
            keys = resp.get("UnprocessedKeys", {}).get(table.name, {}).get("Keys", [])
    return items


def _normalize(item: dict) -> dict:
    """Drop volatile metadata so structural equality is stable."""
    out = {k: v for k, v in item.items() if k not in {"updated_date"}}
    return out


def preview(req: MigrationPreviewRequest) -> MigrationPreviewResponse:
    if req.source == req.target:
        raise HTTPException(status_code=400, detail="source and target must differ")

    if req.items is not None:
        source_items = _batch_get(req.source, req.items)
        target_items = _batch_get(req.target, req.items)
    else:
        source_items = _scan_all(req.source)
        target_items = _scan_all(req.target)

    sks: Iterable[str] = req.items if req.items is not None else source_items.keys()

    results: list[MigrationPreviewItem] = []
    counts = {"new": 0, "exists_identical": 0, "exists_different": 0, "missing_at_source": 0}
    for sk in sks:
        src = source_items.get(sk)
        if not src:
            counts["missing_at_source"] += 1
            continue
        keyword = src.get("keyword", "")
        version = src.get("version", "")
        if sk not in target_items:
            status = "new"
        elif _normalize(target_items[sk]) == _normalize(src):
            status = "exists_identical"
        else:
            status = "exists_different"
        counts[status] += 1
        results.append(
            MigrationPreviewItem(sk=sk, keyword=keyword, version=version, status=status)
        )
    return MigrationPreviewResponse(
        source=req.source, target=req.target, items=results, counts=counts
    )


def apply(req: MigrationApplyRequest) -> MigrationApplyResponse:
    if req.source == req.target:
        raise HTTPException(status_code=400, detail="source and target must differ")
    if not req.dry_run and is_read_only(req.target):
        raise HTTPException(
            status_code=403,
            detail=f"Target '{req.target}' is read-only; migrations to it are disabled.",
        )
    if req.strategy == "replace" and not req.confirm and not req.dry_run:
        raise HTTPException(
            status_code=400,
            detail="strategy=replace requires confirm=true (or dry_run=true)",
        )

    if req.mode == "single":
        if not req.items:
            raise HTTPException(status_code=400, detail="mode=single requires items")
        source_items = _batch_get(req.source, req.items)
        target_items = _batch_get(req.target, req.items)
        candidate_sks = [sk for sk in dict.fromkeys(req.items) if sk in source_items]
    else:
        source_items = _scan_all(req.source)
        target_items = _scan_all(req.target)
        candidate_sks = list(source_items.keys())

    # Validate each item against the model before any write to fail fast on bad data.
    validated: dict[str, dict] = {}
    results: list[MigrationApplyResultItem] = []
    for sk in candidate_sks:
        try:
            db = DbEmailContentTemplateModel(**_from_dynamo(source_items[sk]))
            validated[sk] = _to_dynamo(db.model_dump())
        except Exception as exc:
            results.append(
                MigrationApplyResultItem(sk=sk, action="failed", error=f"validation: {exc}")
            )

    # Decide action per SK.
    to_write: list[tuple[str, dict, str]] = []  # (sk, item, action_label)
    for sk, item in validated.items():
        exists = sk in target_items
        if req.strategy == "keep_existing" and exists:
            action = "would_skip" if req.dry_run else "skipped"
            results.append(MigrationApplyResultItem(sk=sk, action=action))
            continue
        if exists:
            action = "would_overwrite" if req.dry_run else "overwritten"
        else:
            action = "would_write" if req.dry_run else "written"
        to_write.append((sk, item, action))

    if not req.dry_run and to_write:
        target_table = get_table(req.target)
        for chunk in _chunks(to_write, 25):
            try:
                with target_table.batch_writer() as bw:
                    for _, item, _action in chunk:
                        bw.put_item(Item=item)
            except Exception as exc:
                for sk, _, _ in chunk:
                    results.append(
                        MigrationApplyResultItem(sk=sk, action="failed", error=str(exc))
                    )
                continue
            for sk, _, action in chunk:
                results.append(MigrationApplyResultItem(sk=sk, action=action))
    else:
        for sk, _, action in to_write:
            results.append(MigrationApplyResultItem(sk=sk, action=action))

    counts: dict[str, int] = {}
    for r in results:
        counts[r.action] = counts.get(r.action, 0) + 1

    return MigrationApplyResponse(
        source=req.source,
        target=req.target,
        strategy=req.strategy,
        mode=req.mode,
        dry_run=req.dry_run,
        results=results,
        counts=counts,
    )
