export interface VariableConfig {
  required: boolean;
}

export interface BlockContainer {
  highlight: boolean;
}

export interface TextBlock {
  type: "text";
  is_text?: boolean;
  content: string;
  container: BlockContainer;
}

export interface TitleBlock {
  type: "title";
  is_title?: boolean;
  content: string;
  container: BlockContainer;
}

export interface CtaBlock {
  type: "cta";
  is_cta?: boolean;
  text: string;
  link: string;
  container: BlockContainer;
}

export interface ListBlock {
  type: "list";
  is_list?: boolean;
  title: string;
  items: string[];
  container: BlockContainer;
}

export type Block = TextBlock | TitleBlock | CtaBlock | ListBlock;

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
