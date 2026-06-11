import type {
  CreateUpdateTemplateBody,
  EmailTemplate,
  EnvInfo,
  InPlaceUpdateBody,
  MigrationApplyRequest,
  MigrationApplyResponse,
  MigrationPreviewResponse,
} from "./types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`${res.status} ${res.statusText}: ${text}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  listEnvs: () => request<EnvInfo[]>("/api/envs"),

  listTemplates: (env: string, includeDeleted = false) => {
    const q = new URLSearchParams();
    if (includeDeleted) q.set("include_deleted", "true");
    const qs = q.toString();
    return request<EmailTemplate[]>(`/api/${env}/templates${qs ? `?${qs}` : ""}`);
  },

  getTemplate: (env: string, keyword: string, version?: string, includeDeleted = false) => {
    const q = new URLSearchParams();
    if (version) q.set("version", version);
    if (includeDeleted) q.set("include_deleted", "true");
    const qs = q.toString();
    return request<EmailTemplate>(
      `/api/${env}/templates/${encodeURIComponent(keyword)}${qs ? `?${qs}` : ""}`,
    );
  },

  createTemplate: (env: string, body: CreateUpdateTemplateBody) =>
    request<EmailTemplate>(`/api/${env}/templates`, {
      method: "POST",
      body: JSON.stringify(body),
    }),

  createRevision: (env: string, keyword: string, body: CreateUpdateTemplateBody) =>
    request<EmailTemplate>(
      `/api/${env}/templates/${encodeURIComponent(keyword)}/revisions`,
      { method: "POST", body: JSON.stringify(body) },
    ),

  updateInPlace: (env: string, keyword: string, version: string, body: InPlaceUpdateBody) =>
    request<EmailTemplate>(
      `/api/${env}/templates/${encodeURIComponent(keyword)}/${encodeURIComponent(version)}`,
      { method: "PUT", body: JSON.stringify(body) },
    ),

  deleteTemplate: (env: string, keyword: string, version: string, hard = false) => {
    const q = hard ? "?hard=true" : "";
    return request<void>(
      `/api/${env}/templates/${encodeURIComponent(keyword)}/${encodeURIComponent(version)}${q}`,
      { method: "DELETE" },
    );
  },

  restoreTemplate: (env: string, keyword: string, version: string) =>
    request<EmailTemplate>(
      `/api/${env}/templates/${encodeURIComponent(keyword)}/${encodeURIComponent(version)}/restore`,
      { method: "POST" },
    ),

  previewMigration: (source: string, target: string, items?: string[]) =>
    request<MigrationPreviewResponse>("/api/migrate/preview", {
      method: "POST",
      body: JSON.stringify({ source, target, items }),
    }),

  applyMigration: (body: MigrationApplyRequest) =>
    request<MigrationApplyResponse>("/api/migrate/apply", {
      method: "POST",
      body: JSON.stringify(body),
    }),
};
