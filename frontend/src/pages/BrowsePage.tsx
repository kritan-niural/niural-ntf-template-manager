import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/api/client";
import type { Block, EmailTemplate, VariableConfig } from "@/api/types";
import { BlockEditor } from "@/components/BlockEditor";
import { VariablesEditor, extractVariables } from "@/components/VariablesEditor";
import { HtmlPreview } from "@/components/HtmlPreview";
import { useEnv } from "@/state/env";

type Mode = { kind: "view"; template: EmailTemplate } | { kind: "new" } | null;

interface Draft {
  keyword: string;
  subject: string;
  blocks: Block[];
  variables: Record<string, VariableConfig>;
  bg_image: string;
  illustration: string;
  brand_id: string;
  description: string;
}

function draftFrom(t: EmailTemplate): Draft {
  return {
    keyword: t.keyword,
    subject: t.subject,
    blocks: t.blocks,
    variables: t.variables,
    bg_image: t.bg_image ?? "",
    illustration: t.illustration ?? "",
    brand_id: t.brand_id ?? "",
    description: t.description ?? "",
  };
}

function emptyDraft(): Draft {
  return {
    keyword: "",
    subject: "",
    blocks: [],
    variables: {},
    bg_image: "",
    illustration: "",
    brand_id: "",
    description: "",
  };
}

function toBody(d: Draft, keywordOverride?: string) {
  return {
    keyword: keywordOverride ?? d.keyword,
    subject: d.subject,
    blocks: d.blocks,
    variables: d.variables,
    bg_image: d.bg_image || null,
    illustration: d.illustration || null,
    brand_id: d.brand_id || null,
    description: d.description || null,
  };
}

export function BrowsePage() {
  const { selected: env, isReadOnly } = useEnv();
  const readOnly = isReadOnly(env);
  const [items, setItems] = useState<EmailTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [mode, setMode] = useState<Mode>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.listTemplates(env, includeDeleted);
      setItems(list);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [env, includeDeleted]);

  useEffect(() => {
    setMode(null);
    setDraft(null);
    setExpanded(new Set());
    refresh();
  }, [env, includeDeleted, refresh]);

  // Auto-sync detected {{variables}} from blocks into the variables map.
  useEffect(() => {
    if (!draft) return;
    const detected = extractVariables(draft.blocks);
    const missing = detected.filter((n) => !(n in draft.variables));
    if (missing.length === 0) return;
    const next = { ...draft.variables };
    for (const name of missing) next[name] = { required: true };
    setDraft({ ...draft, variables: next });
  }, [draft]);

  const filtered = useMemo(() => {
    const s = search.trim().toLowerCase();
    if (!s) return items;
    return items.filter((i) => i.keyword.toLowerCase().includes(s));
  }, [items, search]);

  const openTemplate = async (keyword: string, version?: string) => {
    setError(null);
    try {
      const t = await api.getTemplate(env, keyword, version, includeDeleted);
      setMode({ kind: "view", template: t });
      setDraft(draftFrom(t));
    } catch (e) {
      setError(String(e));
    }
  };

  const startNew = () => {
    setMode({ kind: "new" });
    setDraft(emptyDraft());
  };

  const saveNew = async () => {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      const created = await api.createTemplate(env, toBody(draft));
      await refresh();
      setMode({ kind: "view", template: created });
      setDraft(draftFrom(created));
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  };

  const saveAsNewRevision = async () => {
    if (!draft || mode?.kind !== "view") return;
    setSaving(true);
    setError(null);
    try {
      const created = await api.createRevision(env, mode.template.keyword, toBody(draft, mode.template.keyword));
      await refresh();
      setMode({ kind: "view", template: created });
      setDraft(draftFrom(created));
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  };

  const saveInPlace = async () => {
    if (!draft || mode?.kind !== "view") return;
    if (!confirm("Save in place will mutate this exact revision. Continue?")) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await api.updateInPlace(env, mode.template.keyword, mode.template.version, {
        subject: draft.subject,
        blocks: draft.blocks,
        variables: draft.variables,
        bg_image: draft.bg_image || null,
        illustration: draft.illustration || null,
        brand_id: draft.brand_id || null,
        description: draft.description || null,
      });
      await refresh();
      setMode({ kind: "view", template: updated });
      setDraft(draftFrom(updated));
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  };

  const doDelete = async (hard: boolean) => {
    if (mode?.kind !== "view") return;
    const label = hard ? "HARD delete (permanent)" : "soft delete";
    if (!confirm(`${label} this template revision?`)) return;
    setSaving(true);
    setError(null);
    try {
      await api.deleteTemplate(env, mode.template.keyword, mode.template.version, hard);
      await refresh();
      setMode(null);
      setDraft(null);
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  };

  const doRestore = async () => {
    if (mode?.kind !== "view") return;
    setSaving(true);
    setError(null);
    try {
      const restored = await api.restoreTemplate(env, mode.template.keyword, mode.template.version);
      await refresh();
      setMode({ kind: "view", template: restored });
      setDraft(draftFrom(restored));
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-12 gap-4">
      {/* left: list */}
      <aside className="col-span-3 rounded-md border border-gray-200 bg-white">
        <div className="border-b border-gray-100 p-2 space-y-2">
          <input
            className="w-full rounded border border-gray-300 px-2 py-1 text-sm"
            placeholder="Search keyword…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="flex items-center justify-between text-xs text-gray-600">
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={includeDeleted}
                onChange={(e) => setIncludeDeleted(e.target.checked)}
              />
              include deleted
            </label>
            {!readOnly && (
              <button
                className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-indigo-700"
                onClick={startNew}
              >
                + new template
              </button>
            )}
          </div>
        </div>
        <div className="max-h-[calc(100vh-220px)] overflow-y-auto">
          {loading && <div className="p-3 text-sm text-gray-500">loading…</div>}
          {!loading && filtered.length === 0 && (
            <div className="p-3 text-sm text-gray-400 italic">no templates</div>
          )}
          {filtered.map((t) => {
            const isOpen = expanded.has(t.keyword);
            const isActive = mode?.kind === "view" && mode.template.keyword === t.keyword;
            const revs = [t.version, ...(t.previous_versions ?? [])];
            return (
              <div key={t.keyword} className={`border-b border-gray-100 ${isActive ? "bg-indigo-50" : ""}`}>
                <button
                  onClick={() => openTemplate(t.keyword)}
                  className="block w-full text-left px-3 py-2 hover:bg-gray-50"
                >
                  <div className="text-sm font-medium truncate">{t.keyword}</div>
                  <div className="text-xs text-gray-500 truncate">{t.subject}</div>
                  <div className="mt-0.5 flex items-center gap-2 text-[10px] text-gray-400">
                    <span>v {t.version}</span>
                    {revs.length > 1 && (
                      <span
                        onClick={(e) => {
                          e.stopPropagation();
                          const next = new Set(expanded);
                          if (isOpen) next.delete(t.keyword);
                          else next.add(t.keyword);
                          setExpanded(next);
                        }}
                        className="cursor-pointer rounded bg-gray-100 px-1 py-0.5 hover:bg-gray-200"
                      >
                        {revs.length} revs {isOpen ? "▾" : "▸"}
                      </span>
                    )}
                  </div>
                </button>
                {isOpen && revs.length > 1 && (
                  <div className="bg-gray-50 px-3 pb-2">
                    {revs.map((v) => (
                      <button
                        key={v}
                        onClick={() => openTemplate(t.keyword, v)}
                        className={`block w-full text-left text-xs py-0.5 hover:underline ${
                          mode?.kind === "view" && mode.template.version === v
                            ? "font-semibold text-indigo-700"
                            : "text-gray-600"
                        }`}
                      >
                        · {v}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </aside>

      {/* center: editor */}
      <section className="col-span-5">
        {error && (
          <div className="mb-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 whitespace-pre-wrap">
            {error}
          </div>
        )}
        {!mode || !draft ? (
          <div className="rounded-md border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-500">
            Select a template on the left or click <span className="font-medium">+ new</span>.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-md border border-gray-200 bg-white p-4 shadow-sm space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Keyword">
                  <input
                    className="w-full rounded border border-gray-300 px-2 py-1 text-sm font-mono disabled:bg-gray-50"
                    value={draft.keyword}
                    disabled={mode.kind === "view"}
                    onChange={(e) => setDraft({ ...draft, keyword: e.target.value })}
                  />
                </Field>
                <Field label={mode.kind === "view" ? `Version (SK suffix)` : "Version"}>
                  <input
                    className="w-full rounded border border-gray-300 px-2 py-1 text-sm font-mono bg-gray-50"
                    value={mode.kind === "view" ? mode.template.version : "(stamped on save)"}
                    readOnly
                  />
                </Field>
              </div>
              <Field label="Subject">
                <input
                  className="w-full rounded border border-gray-300 px-2 py-1 text-sm"
                  value={draft.subject}
                  onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Description">
                  <input
                    className="w-full rounded border border-gray-300 px-2 py-1 text-sm"
                    value={draft.description}
                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  />
                </Field>
                <Field label="Brand ID">
                  <input
                    className="w-full rounded border border-gray-300 px-2 py-1 text-sm"
                    value={draft.brand_id}
                    onChange={(e) => setDraft({ ...draft, brand_id: e.target.value })}
                  />
                </Field>
                <Field label="bg_image">
                  <input
                    className="w-full rounded border border-gray-300 px-2 py-1 text-sm"
                    value={draft.bg_image}
                    onChange={(e) => setDraft({ ...draft, bg_image: e.target.value })}
                  />
                </Field>
                <Field label="illustration">
                  <input
                    className="w-full rounded border border-gray-300 px-2 py-1 text-sm"
                    value={draft.illustration}
                    onChange={(e) => setDraft({ ...draft, illustration: e.target.value })}
                  />
                </Field>
              </div>
            </div>

            <Section title="Blocks">
              <BlockEditor
                blocks={draft.blocks}
                onChange={(blocks) => setDraft({ ...draft, blocks })}
              />
            </Section>

            <Section title="Variables">
              <VariablesEditor
                variables={draft.variables}
                autoDetectedNames={extractVariables(draft.blocks)}
                onChange={(variables) => setDraft({ ...draft, variables })}
              />
            </Section>

            <div className="sticky bottom-0 -mx-1 flex flex-wrap items-center gap-2 rounded-md border border-gray-200 bg-white p-3 shadow-sm">
              {readOnly ? (
                <div className="flex items-center gap-2 text-sm text-red-700">
                  🔒 <span className="font-medium">{env}</span> is read-only — writes are disabled.
                </div>
              ) : mode.kind === "new" ? (
                <button
                  disabled={saving || !draft.keyword || draft.blocks.length === 0}
                  onClick={saveNew}
                  className="rounded bg-indigo-600 px-3 py-1.5 text-sm text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving ? "saving…" : "Create"}
                </button>
              ) : (
                <>
                  <button
                    disabled={saving}
                    onClick={saveAsNewRevision}
                    className="rounded bg-indigo-600 px-3 py-1.5 text-sm text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    Save as new revision
                  </button>
                  <button
                    disabled={saving}
                    onClick={saveInPlace}
                    className="rounded border border-indigo-600 px-3 py-1.5 text-sm text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
                    title="Mutates the existing SK (diverges from prod admin panel semantics)"
                  >
                    Save in place
                  </button>
                  <div className="grow" />
                  {mode.template.deleted_date ? (
                    <button
                      disabled={saving}
                      onClick={doRestore}
                      className="rounded border border-green-600 px-3 py-1.5 text-sm text-green-700 hover:bg-green-50 disabled:opacity-50"
                    >
                      Restore
                    </button>
                  ) : (
                    <>
                      <button
                        disabled={saving}
                        onClick={() => doDelete(false)}
                        className="rounded border border-red-300 px-3 py-1.5 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        Soft delete
                      </button>
                      <button
                        disabled={saving}
                        onClick={() => doDelete(true)}
                        className="rounded bg-red-600 px-3 py-1.5 text-sm text-white hover:bg-red-700 disabled:opacity-50"
                      >
                        Hard delete
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </section>

      {/* right: preview */}
      <aside className="col-span-4">
        {draft && (
          <div className="sticky top-4">
            <div className="mb-2 text-xs uppercase text-gray-500">Preview</div>
            <HtmlPreview subject={draft.subject} blocks={draft.blocks} />
          </div>
        )}
      </aside>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-0.5 block text-xs uppercase text-gray-500">{label}</span>
      {children}
    </label>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 text-xs uppercase text-gray-500">{title}</div>
      {children}
    </div>
  );
}
