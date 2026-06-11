import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/api/client";
import type {
  MigrationApplyResponse,
  MigrationPreviewItem,
  MigrationPreviewResponse,
  MigrationStrategy,
} from "@/api/types";
import { useEnv } from "@/state/env";

const STATUS_BADGE: Record<MigrationPreviewItem["status"], string> = {
  new: "bg-green-100 text-green-700",
  exists_identical: "bg-gray-100 text-gray-600",
  exists_different: "bg-amber-100 text-amber-800",
};

export function MigratePage() {
  const { envs, isReadOnly } = useEnv();
  const [source, setSource] = useState<string>("");
  const [target, setTarget] = useState<string>("");
  const [strategy, setStrategy] = useState<MigrationStrategy>("keep_existing");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [statusFilter, setStatusFilter] = useState<"all" | MigrationPreviewItem["status"]>("all");
  const [search, setSearch] = useState("");

  const [preview, setPreview] = useState<MigrationPreviewResponse | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [applying, setApplying] = useState(false);
  const [result, setResult] = useState<MigrationApplyResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Init source/target to first two envs.
  useEffect(() => {
    if (!source && envs.length) setSource(envs[0].id);
    if (!target && envs.length > 1) setTarget(envs[1].id);
  }, [envs, source, target]);

  const refreshPreview = useCallback(async () => {
    if (!source || !target || source === target) return;
    setLoadingPreview(true);
    setError(null);
    setResult(null);
    try {
      const p = await api.previewMigration(source, target);
      setPreview(p);
      setSelected(new Set());
    } catch (e) {
      setError(String(e));
    } finally {
      setLoadingPreview(false);
    }
  }, [source, target]);

  useEffect(() => {
    setPreview(null);
    setSelected(new Set());
    setResult(null);
    if (source && target && source !== target) refreshPreview();
  }, [source, target, refreshPreview]);

  const filtered = useMemo(() => {
    if (!preview) return [] as MigrationPreviewItem[];
    const s = search.trim().toLowerCase();
    return preview.items.filter((i) => {
      if (statusFilter !== "all" && i.status !== statusFilter) return false;
      if (s && !i.keyword.toLowerCase().includes(s) && !i.sk.toLowerCase().includes(s)) return false;
      return true;
    });
  }, [preview, statusFilter, search]);

  const swap = () => {
    const s = source;
    setSource(target);
    setTarget(s);
  };

  const toggle = (sk: string) => {
    const next = new Set(selected);
    if (next.has(sk)) next.delete(sk);
    else next.add(sk);
    setSelected(next);
  };
  const toggleAllVisible = () => {
    const allSelected = filtered.every((i) => selected.has(i.sk));
    const next = new Set(selected);
    if (allSelected) filtered.forEach((i) => next.delete(i.sk));
    else filtered.forEach((i) => next.add(i.sk));
    setSelected(next);
  };

  const runApply = async (dryRun: boolean) => {
    if (!source || !target) return;
    if (strategy === "replace" && !dryRun) {
      if (!confirm("Replace strategy will OVERWRITE matching SKs at target. Continue?")) return;
    }
    setApplying(true);
    setError(null);
    try {
      const mode = selected.size > 0 ? "single" : "all";
      const r = await api.applyMigration({
        source,
        target,
        mode,
        strategy,
        items: selected.size > 0 ? Array.from(selected) : null,
        dry_run: dryRun,
        confirm: strategy === "replace",
      });
      setResult(r);
      if (!dryRun) await refreshPreview();
    } catch (e) {
      setError(String(e));
    } finally {
      setApplying(false);
    }
  };

  const counts = preview?.counts ?? {};
  const sameEnvs = source && target && source === target;
  const targetReadOnly = !!target && isReadOnly(target);

  return (
    <div className="space-y-4">
      {/* controls */}
      <div className="rounded-md border border-gray-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <EnvPicker label="Source" value={source} onChange={setSource} envs={envs} />
          <button
            className="mb-1 rounded border border-gray-300 px-2 py-1 text-sm hover:bg-gray-50"
            onClick={swap}
            title="Swap source/target"
          >
            ⇄
          </button>
          <EnvPicker label="Target" value={target} onChange={setTarget} envs={envs} />
          <div className="grow" />
          <button
            className="rounded border border-gray-300 bg-white px-3 py-1.5 text-sm hover:bg-gray-50"
            onClick={refreshPreview}
            disabled={loadingPreview || !!sameEnvs}
          >
            {loadingPreview ? "loading…" : "refresh"}
          </button>
        </div>
        {sameEnvs && (
          <div className="mt-2 text-sm text-amber-700">
            Source and target must be different.
          </div>
        )}
        {targetReadOnly && !sameEnvs && (
          <div className="mt-2 text-sm text-red-700">
            🔒 Target <span className="font-medium">{target}</span> is read-only — Apply is
            disabled. Dry-run still works.
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <FieldGroup label="Strategy">
            <Radio
              name="strategy"
              value="keep_existing"
              current={strategy}
              onChange={setStrategy}
              title="Skip any key that already exists at the target. Only new keys are written."
            >
              keep existing
            </Radio>
            <Radio
              name="strategy"
              value="replace"
              current={strategy}
              onChange={setStrategy}
              title="Overwrite keys at the target even if they already exist. Use with caution."
            >
              replace
            </Radio>
          </FieldGroup>
          <div className="grow" />
          <span className="group relative">
            <button
              className="rounded border border-indigo-600 px-3 py-1.5 text-sm text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
              onClick={() => runApply(true)}
              disabled={
                applying ||
                !preview ||
                selected.size === 0 ||
                !!sameEnvs
              }
            >
              Dry run
            </button>
            {(!preview || selected.size === 0) && !applying && !sameEnvs && (
              <span className="pointer-events-none absolute bottom-full right-0 z-10 mb-1.5 w-48 rounded bg-gray-800 px-2.5 py-1.5 text-xs text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
                {!preview ? "Load a preview first" : "Select at least one template to dry-run"}
              </span>
            )}
          </span>
          <span className="group relative">
            <button
              className="rounded bg-indigo-600 px-3 py-1.5 text-sm text-white hover:bg-indigo-700 disabled:opacity-50"
              onClick={() => runApply(false)}
              disabled={
                applying ||
                !preview ||
                selected.size === 0 ||
                !!sameEnvs ||
                targetReadOnly
              }
            >
              {applying ? "applying…" : "Apply"}
            </button>
            {(!preview || selected.size === 0) && !applying && !sameEnvs && !targetReadOnly && (
              <span className="pointer-events-none absolute bottom-full right-0 z-10 mb-1.5 w-48 rounded bg-gray-800 px-2.5 py-1.5 text-xs text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
                {!preview ? "Load a preview first" : "Select at least one template to apply"}
              </span>
            )}
            {targetReadOnly && !sameEnvs && (
              <span className="pointer-events-none absolute bottom-full right-0 z-10 mb-1.5 w-48 rounded bg-gray-800 px-2.5 py-1.5 text-xs text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
                {target} is read-only
              </span>
            )}
          </span>
        </div>
      </div>

      {error && (
        <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 whitespace-pre-wrap">
          {error}
        </div>
      )}

      {/* result */}
      {result && (
        <div className="rounded-md border border-gray-200 bg-white p-4 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <span className="font-medium">
              {result.dry_run ? "Dry-run result" : "Apply result"}
            </span>
            <span className="text-xs text-gray-500">
              {result.source} → {result.target} · {result.strategy} · {result.mode}
            </span>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {Object.entries(result.counts).map(([k, v]) => (
              <span key={k} className="rounded bg-gray-100 px-2 py-0.5">
                {k}: {v}
              </span>
            ))}
          </div>
          {result.results.some((r) => r.error) && (
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer text-red-700">errors</summary>
              <ul className="mt-1 list-disc pl-5 text-xs">
                {result.results
                  .filter((r) => r.error)
                  .map((r) => (
                    <li key={r.sk} className="font-mono">
                      {r.sk}: {r.error}
                    </li>
                  ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {/* preview */}
      <div className="rounded-md border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 p-3 text-sm">
          <div className="font-medium">Preview</div>
          <div className="text-xs text-gray-500">
            {preview ? `${preview.items.length} items` : "—"}
          </div>
          <div className="grow" />
          {(["all", "new", "exists_different", "exists_identical"] as const).map((s) => (
            <button
              key={s}
              className={`rounded px-2 py-0.5 text-xs ${
                statusFilter === s
                  ? "bg-indigo-600 text-white"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
              }`}
              onClick={() => setStatusFilter(s)}
            >
              {s} {s !== "all" && `(${counts[s] ?? 0})`}
            </button>
          ))}
          <input
            className="rounded border border-gray-300 px-2 py-1 text-sm"
            placeholder="search keyword…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="max-h-[60vh] overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="w-8 px-3 py-2">
                  <input
                    type="checkbox"
                    onChange={toggleAllVisible}
                    checked={filtered.length > 0 && filtered.every((i) => selected.has(i.sk))}
                  />
                </th>
                <th className="px-3 py-2 font-medium">keyword</th>
                <th className="px-3 py-2 font-medium">version</th>
                <th className="px-3 py-2 font-medium">status</th>
              </tr>
            </thead>
            <tbody>
              {!preview && (
                <tr>
                  <td className="px-3 py-3 text-gray-400 italic" colSpan={4}>
                    pick two different envs to see the diff
                  </td>
                </tr>
              )}
              {preview && filtered.length === 0 && (
                <tr>
                  <td className="px-3 py-3 text-gray-400 italic" colSpan={4}>
                    no items match filters
                  </td>
                </tr>
              )}
              {filtered.map((i) => (
                <tr
                  key={i.sk}
                  className="cursor-pointer border-t border-gray-100 hover:bg-gray-50"
                  onClick={() => toggle(i.sk)}
                >
                  <td className="px-3 py-1.5">
                    <input
                      type="checkbox"
                      checked={selected.has(i.sk)}
                      onChange={() => toggle(i.sk)}
                      onClick={(e) => e.stopPropagation()}
                    />
                  </td>
                  <td className="px-3 py-1.5 font-mono">{i.keyword}</td>
                  <td className="px-3 py-1.5 font-mono text-xs text-gray-600">{i.version}</td>
                  <td className="px-3 py-1.5">
                    <span className={`rounded px-2 py-0.5 text-xs ${STATUS_BADGE[i.status]}`}>
                      {i.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function EnvPicker({
  label,
  value,
  onChange,
  envs,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  envs: { id: string; table: string }[];
}) {
  return (
    <label className="block">
      <span className="mb-0.5 block text-xs uppercase text-gray-500">{label}</span>
      <select
        className="rounded border border-gray-300 bg-white px-2 py-1.5 text-sm"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {envs.map((e) => (
          <option key={e.id} value={e.id}>
            {e.id} ({e.table})
          </option>
        ))}
      </select>
    </label>
  );
}

function FieldGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-0.5 text-xs uppercase text-gray-500">{label}</div>
      <div className="flex gap-3 text-sm">{children}</div>
    </div>
  );
}

function Radio<T extends string>({
  name,
  value,
  current,
  onChange,
  title,
  children,
}: {
  name: string;
  value: T;
  current: T;
  onChange: (v: T) => void;
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex items-center gap-1" title={title}>
      <input
        type="radio"
        name={name}
        checked={current === value}
        onChange={() => onChange(value)}
      />
      {children}
      {title && (
        <span className="group relative ml-0.5 cursor-default select-none text-gray-400 hover:text-gray-600">
          ⓘ
          <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1.5 w-56 -translate-x-1/2 rounded bg-gray-800 px-2.5 py-1.5 text-xs font-normal text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
            {title}
          </span>
        </span>
      )}
    </label>
  );
}
