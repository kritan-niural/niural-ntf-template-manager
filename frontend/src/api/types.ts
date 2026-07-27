export interface VariableConfig {
  required: boolean;
}

export interface BlockContainer {
  highlight: boolean;
}

export interface TextBlock {
  type: "text";
  content: string;
  container: BlockContainer;
}

export interface TitleBlock {
  type: "title";
  content: string;
  container: BlockContainer;
}

export interface CtaBlock {
  type: "cta";
  text: string;
  link: string;
  container: BlockContainer;
}

export interface ListBlock {
  type: "list";
  title: string;
  items: string[];
  container: BlockContainer;
}

/**
 * Wrapper block whose children render only when `condition` resolves to true.
 * Deliberately has no `container` — the renderer flattens conditionals away
 * before the SendGrid template sees them.
 */
export interface ConditionalBlock {
  type: "conditional";
  condition: string;
  blocks: Block[];
}

export type Block = TextBlock | TitleBlock | CtaBlock | ListBlock | ConditionalBlock;

/** Blocks that carry a `container`; conditional is the sole exception. */
export type ContainerBlock = Exclude<Block, ConditionalBlock>;

/** Keep in sync with MAX_CONDITIONAL_NESTING_DEPTH in backend/app/models.py. */
export const MAX_CONDITIONAL_NESTING_DEPTH = 5;

export interface EmailTemplate {
  id: string; // SK
  keyword: string;
  version: string;
  subject: string;
  blocks: Block[];
  variables: Record<string, VariableConfig>;
  bg_image?: string | null;
  illustration?: string | null;
  brand_id?: string | null;
  description?: string | null;
  created_date: string;
  updated_date?: string | null;
  deleted_date?: string | null;
  previous_versions?: string[] | null;
}

export interface CreateUpdateTemplateBody {
  keyword: string;
  subject: string;
  blocks: Block[];
  variables: Record<string, VariableConfig>;
  bg_image?: string | null;
  illustration?: string | null;
  brand_id?: string | null;
  description?: string | null;
}

export interface InPlaceUpdateBody {
  subject: string;
  blocks: Block[];
  variables: Record<string, VariableConfig>;
  bg_image?: string | null;
  illustration?: string | null;
  brand_id?: string | null;
  description?: string | null;
}

export type MigrationStrategy = "keep_existing" | "replace";
export type MigrationMode = "single" | "all";
export type MigrationItemStatus = "new" | "exists_identical" | "exists_different";

export interface MigrationPreviewItem {
  sk: string;
  keyword: string;
  version: string;
  status: MigrationItemStatus;
}

export interface MigrationPreviewResponse {
  source: string;
  target: string;
  items: MigrationPreviewItem[];
  counts: Record<string, number>;
}

export interface MigrationApplyRequest {
  source: string;
  target: string;
  mode: MigrationMode;
  strategy: MigrationStrategy;
  items?: string[] | null;
  dry_run?: boolean;
  confirm?: boolean;
}

export interface MigrationApplyResultItem {
  sk: string;
  action: string;
  error?: string | null;
}

export interface MigrationApplyResponse {
  source: string;
  target: string;
  strategy: MigrationStrategy;
  mode: MigrationMode;
  dry_run: boolean;
  results: MigrationApplyResultItem[];
  counts: Record<string, number>;
}

export interface EnvInfo {
  id: string;
  table: string;
  read_only: boolean;
}
