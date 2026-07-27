import type { Block, VariableConfig } from "@/api/types";
import { useState } from "react";

const VAR_PATTERN = /\{\{\s*([a-zA-Z_][\w.]*)\s*\}\}/g;

function blockTextFields(b: Block): string[] {
  switch (b.type) {
    case "text":
    case "title":
      return [b.content];
    case "cta":
      return [b.text, b.link];
    case "list":
      return [b.title, ...b.items];
    case "conditional":
      // `condition` is handled separately — it's a bare name, not a {{ }} placeholder.
      return b.blocks.flatMap(blockTextFields);
  }
}

/** Bare condition names, which VAR_PATTERN can't see because they aren't wrapped. */
function conditionNames(blocks: Block[]): string[] {
  return blocks.flatMap((b) =>
    b.type === "conditional" ? [b.condition, ...conditionNames(b.blocks)] : [],
  );
}

export function extractVariables(blocks: Block[]): string[] {
  const found = new Set<string>();
  for (const b of blocks) {
    for (const field of blockTextFields(b)) {
      if (!field) continue;
      for (const m of field.matchAll(VAR_PATTERN)) found.add(m[1]);
    }
  }
  for (const name of conditionNames(blocks)) {
    if (name.trim()) found.add(name.trim());
  }
  return [...found].sort();
}

interface Props {
  variables: Record<string, VariableConfig>;
  onChange: (next: Record<string, VariableConfig>) => void;
  autoDetectedNames?: string[];
}

export function VariablesEditor({ variables, onChange, autoDetectedNames }: Props) {
  const [newName, setNewName] = useState("");
  const entries = Object.entries(variables);
  const autoDetected = new Set(autoDetectedNames ?? []);

  const setRequired = (name: string, required: boolean) =>
    onChange({ ...variables, [name]: { required } });
  const remove = (name: string) => {
    const next = { ...variables };
    delete next[name];
    onChange(next);
  };
  const add = () => {
    const name = newName.trim();
    if (!name || name in variables) return;
    onChange({ ...variables, [name]: { required: true } });
    setNewName("");
  };

  return (
    <div className="rounded-md border border-gray-200 bg-white">
      {autoDetectedNames !== undefined && (
        <div className="border-b border-gray-100 bg-gray-50 px-3 py-1.5 text-xs text-gray-500">
          Auto-synced from blocks · new <code>{`{{vars}}`}</code> are added as required.
        </div>
      )}
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
          <tr>
            <th className="px-3 py-2 font-medium">name</th>
            <th className="px-3 py-2 font-medium">required</th>
            <th className="w-10"></th>
          </tr>
        </thead>
        <tbody>
          {entries.length === 0 && (
            <tr>
              <td className="px-3 py-2 text-gray-400 italic" colSpan={3}>
                no variables
              </td>
            </tr>
          )}
          {entries.map(([name, cfg]) => (
            <tr key={name} className="border-t border-gray-100">
              <td className="px-3 py-1.5 font-mono">
                <span className="inline-flex items-center gap-1.5">
                  {name}
                  {autoDetected.has(name) && (
                    <span
                      className="rounded bg-indigo-50 px-1 py-px text-[10px] font-medium text-indigo-700"
                      title="Detected in blocks"
                    >
                      auto
                    </span>
                  )}
                </span>
              </td>
              <td className="px-3 py-1.5">
                <input
                  type="checkbox"
                  checked={cfg.required}
                  onChange={(e) => setRequired(name, e.target.checked)}
                />
              </td>
              <td className="px-2 py-1.5 text-right">
                <button
                  className="text-xs text-red-600 hover:bg-red-50 px-2 rounded"
                  onClick={() => remove(name)}
                >
                  remove
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex gap-2 border-t border-gray-100 p-2">
        <input
          className="flex-1 rounded border border-gray-300 px-2 py-1 text-sm font-mono"
          placeholder="variable_name"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
        />
        <button
          className="rounded bg-indigo-600 px-3 py-1 text-sm text-white hover:bg-indigo-700"
          onClick={add}
        >
          add
        </button>
      </div>
    </div>
  );
}
