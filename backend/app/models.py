from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class _Base(BaseModel):
    model_config = ConfigDict(extra="ignore", populate_by_name=True)


class EmailContentVariableConfig(_Base):
    required: bool


class EmailTemplateBlockContainer(_Base):
    highlight: bool = False


class EmailTemplateTextBlock(_Base):
    type: Literal["text"] = "text"
    content: str
    container: EmailTemplateBlockContainer = Field(default_factory=EmailTemplateBlockContainer)


class EmailTemplateTitleBlock(_Base):
    type: Literal["title"] = "title"
    content: str
    container: EmailTemplateBlockContainer = Field(default_factory=EmailTemplateBlockContainer)


class EmailTemplateCtaBlock(_Base):
    type: Literal["cta"] = "cta"
    text: str
    link: str
    container: EmailTemplateBlockContainer = Field(default_factory=EmailTemplateBlockContainer)


class EmailTemplateListBlock(_Base):
    type: Literal["list"] = "list"
    title: str
    items: list[str]
    container: EmailTemplateBlockContainer = Field(default_factory=EmailTemplateBlockContainer)


EmailTemplateBlock = Annotated[
    EmailTemplateTextBlock
    | EmailTemplateTitleBlock
    | EmailTemplateCtaBlock
    | EmailTemplateListBlock,
    Field(discriminator="type"),
]


class DbEmailContentTemplateModel(_Base):
    PK: str
    SK: str
    keyword: str
    version: str
    subject: str
    blocks: list[EmailTemplateBlock]
    variables: dict[str, EmailContentVariableConfig]
    bg_image: str | None = None
    illustration: str | None = None
    brand_id: str | None = None
    description: str | None = None
    created_date: str
    updated_date: str | None = None
    deleted_date: str | None = None


class EmailTemplateResponseModel(_Base):
    id: str
    keyword: str
    version: str
    subject: str
    blocks: list[EmailTemplateBlock]
    variables: dict[str, EmailContentVariableConfig]
    bg_image: str | None = None
    illustration: str | None = None
    brand_id: str | None = None
    description: str | None = None
    created_date: datetime
    updated_date: datetime | None = None
    deleted_date: datetime | None = None
    previous_versions: list[str] | None = None

    @classmethod
    def from_db_model(cls, db: DbEmailContentTemplateModel) -> "EmailTemplateResponseModel":
        return cls(id=db.SK, **db.model_dump(exclude={"PK", "SK"}))


class CreateUpdateEmailTemplateRequestModel(_Base):
    # The SK is built as f"{prefix}#{keyword}#{version}", so the keyword must not
    # contain the '#' delimiter, and its length is bounded to keep the SK well
    # under DynamoDB's 1024-byte sort-key limit.
    keyword: str = Field(min_length=1, max_length=256)
    subject: str
    blocks: list[EmailTemplateBlock] = Field(min_length=1)
    variables: dict[str, EmailContentVariableConfig]
    bg_image: str | None = None
    illustration: str | None = None
    brand_id: str | None = None
    description: str | None = None

    @field_validator("keyword")
    @classmethod
    def _keyword_safe(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("keyword must not be blank")
        if "#" in v:
            raise ValueError("keyword must not contain '#' (reserved as the sort-key delimiter)")
        return v


class InPlaceUpdateRequestModel(_Base):
    """Mutate an existing SK. keyword/version are taken from the path and remain immutable."""

    subject: str
    blocks: list[EmailTemplateBlock] = Field(min_length=1)
    variables: dict[str, EmailContentVariableConfig]
    bg_image: str | None = None
    illustration: str | None = None
    brand_id: str | None = None
    description: str | None = None


MigrationStrategy = Literal["keep_existing", "replace"]
MigrationMode = Literal["single", "all"]
MigrationItemStatus = Literal["new", "exists_identical", "exists_different"]
MigrationApplyAction = Literal["written", "skipped", "overwritten", "would_write", "would_skip", "would_overwrite", "failed"]


class MigrationPreviewRequest(_Base):
    source: str
    target: str
    items: list[str] | None = None  # specific SKs; None = full table


class MigrationPreviewItem(_Base):
    sk: str
    keyword: str
    version: str
    status: MigrationItemStatus


class MigrationPreviewResponse(_Base):
    source: str
    target: str
    items: list[MigrationPreviewItem]
    counts: dict[str, int]


class MigrationApplyRequest(_Base):
    source: str
    target: str
    mode: MigrationMode
    strategy: MigrationStrategy
    items: list[str] | None = None
    dry_run: bool = False
    confirm: bool = False  # required true when strategy == "replace"


class MigrationApplyResultItem(_Base):
    sk: str
    action: MigrationApplyAction
    error: str | None = None


class MigrationApplyResponse(_Base):
    source: str
    target: str
    strategy: MigrationStrategy
    mode: MigrationMode
    dry_run: bool
    results: list[MigrationApplyResultItem]
    counts: dict[str, int]
