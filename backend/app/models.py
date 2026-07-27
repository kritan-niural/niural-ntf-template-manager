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


# Bounds recursion in the conditional block tree. Validation of a deeply nested
# payload is quadratic-ish, so cap it well below anything a real template needs.
MAX_CONDITIONAL_NESTING_DEPTH = 5


class EmailTemplateConditionalBlock(_Base):
    """Wrapper block whose children render only when `condition` resolves to true.

    Mirrors the notification-subsystem model: `condition` names a variable in
    template_data whose value must be "true"/"false" (case-insensitive). Note
    there is deliberately no `container` field — the renderer flattens
    conditionals away before the SendGrid template ever sees them.
    """

    type: Literal["conditional"] = "conditional"
    condition: str = Field(min_length=1)
    blocks: list["EmailTemplateBlock"] = Field(min_length=1)

    @field_validator("condition")
    @classmethod
    def _condition_is_var_name(cls, v: str) -> str:
        v = v.strip()
        if not v.isidentifier():
            raise ValueError(
                "condition must be a bare template variable name "
                "(letters, digits, underscore; not starting with a digit)"
            )
        return v

    @field_validator("blocks")
    @classmethod
    def _bounded_nesting(cls, v: list) -> list:
        # Children are validated before this runs, so `v` is fully built and the
        # outermost conditional sees the true depth of the whole subtree.
        if 1 + _conditional_depth(v) > MAX_CONDITIONAL_NESTING_DEPTH:
            raise ValueError(
                f"conditional blocks may not nest more than "
                f"{MAX_CONDITIONAL_NESTING_DEPTH} levels deep"
            )
        return v


def _conditional_depth(blocks: list) -> int:
    """Max conditional-nesting depth within a block list (0 = no conditionals)."""
    return max(
        (
            1 + _conditional_depth(b.blocks)
            for b in blocks
            if isinstance(b, EmailTemplateConditionalBlock)
        ),
        default=0,
    )


EmailTemplateBlock = Annotated[
    EmailTemplateTextBlock
    | EmailTemplateTitleBlock
    | EmailTemplateCtaBlock
    | EmailTemplateListBlock
    | EmailTemplateConditionalBlock,
    Field(discriminator="type"),
]

EmailTemplateConditionalBlock.model_rebuild()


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
