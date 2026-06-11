from fastapi import APIRouter

from app.models import (
    MigrationApplyRequest,
    MigrationApplyResponse,
    MigrationPreviewRequest,
    MigrationPreviewResponse,
)
from app.services import migration

router = APIRouter(prefix="/api/migrate", tags=["migrate"])


@router.post("/preview", response_model=MigrationPreviewResponse)
def preview(req: MigrationPreviewRequest):
    return migration.preview(req)


@router.post("/apply", response_model=MigrationApplyResponse)
def apply(req: MigrationApplyRequest):
    return migration.apply(req)
