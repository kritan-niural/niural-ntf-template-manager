from fastapi import APIRouter

from app.models import (
    CreateUpdateEmailTemplateRequestModel,
    EmailTemplateResponseModel,
    InPlaceUpdateRequestModel,
)
from app.services import dynamo

router = APIRouter(prefix="/api/{env}/templates", tags=["templates"])


@router.get("", response_model=list[EmailTemplateResponseModel])
def list_templates(env: str, keyword: str | None = None, include_deleted: bool = False):
    return dynamo.list_templates_grouped(env, keyword=keyword, include_deleted=include_deleted)


@router.get("/{keyword}", response_model=EmailTemplateResponseModel)
def get_template(env: str, keyword: str, version: str | None = None, include_deleted: bool = False):
    return dynamo.get_template(env, keyword, version=version, include_deleted=include_deleted)


@router.post("", response_model=EmailTemplateResponseModel, status_code=201)
def create_template(env: str, body: CreateUpdateEmailTemplateRequestModel):
    """Create a new template (also used for 'Save as new revision')."""
    return dynamo.create_revision(env, body)


@router.post("/{keyword}/revisions", response_model=EmailTemplateResponseModel, status_code=201)
def create_revision(env: str, keyword: str, body: CreateUpdateEmailTemplateRequestModel):
    """Explicit 'Save as new revision' — keyword in path wins."""
    body = body.model_copy(update={"keyword": keyword})
    return dynamo.create_revision(env, body)


@router.put("/{keyword}/{version}", response_model=EmailTemplateResponseModel)
def update_in_place(env: str, keyword: str, version: str, body: InPlaceUpdateRequestModel):
    """In-place edit: mutates the existing SK and stamps updated_date."""
    return dynamo.update_in_place(env, keyword, version, body)


@router.delete("/{keyword}/{version}", status_code=204)
def delete_template(env: str, keyword: str, version: str, hard: bool = False):
    if hard:
        dynamo.hard_delete(env, keyword, version)
    else:
        dynamo.soft_delete(env, keyword, version)


@router.post("/{keyword}/{version}/restore", response_model=EmailTemplateResponseModel)
def restore_template(env: str, keyword: str, version: str):
    return dynamo.restore(env, keyword, version)
