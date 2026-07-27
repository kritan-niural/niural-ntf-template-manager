import type { Block, ContainerBlock } from "@/api/types";
import { MAX_CONDITIONAL_NESTING_DEPTH } from "@/api/types";

/** Block fields can't contain raw newlines; convert any \n the user types into <br>. */
function sanitize(value: string): string {
  return value.replace(/\r\n?|\n/g, "<br>");
}

/** Returns a list of human-readable issues for a block, or [] when valid. */
export function blockIssues(b: Block): string[] {
  const issues: string[] = [];
  const blank = (s: string | undefined) => !s || !s.trim();
  switch (b.type) {
    case "text":
    case "title":
      if (blank(b.content)) issues.push("content is empty");
      break;
    case "cta":
      if (blank(b.text)) issues.push("button text is empty");
      if (blank(b.link)) issues.push("link is empty");
      break;
    case "list":
      if (blank(b.title)) issues.push("title is empty");
      if (b.items.length === 0) issues.push("no items");
      else if (b.items.some(blank)) issues.push("at least one item is empty");
      break;
    case "conditional":
      // Mirrors the backend validators so bad input is caught before saving.
      if (blank(b.condition)) issues.push("condition is empty");
      else if (!/^[A-Za-z_]\w*$/.test(b.condition.trim()))
        issues.push("condition must be a bare variable name (no {{ }})");
      if (b.blocks.length === 0) issues.push("no blocks inside");
      else if (b.blocks.some((child) => blockIssues(child).length > 0))
        issues.push("a nested block has issues");
      break;
  }
  return issues;
}

function emptyBlock(type: Block["type"]): Block {
  const container = { highlight: false };
  switch (type) {
    case "text":
    case "title":
      return { type, content: "", container };
    case "cta":
      return { type, text: "", link: "", container };
    case "list":
      return { type, title: "", items: [""], container };
    case "conditional":
      return { type, condition: "", blocks: [] };
  }
}

interface Props {
  blocks: Block[];
  onChange: (next: Block[]) => void;
  /** Conditional nesting level of this editor; 0 at the top of the template. */
  depth?: number;
}

export function BlockEditor({ blocks, onChange, depth = 0 }: Props) {
  const update = (i: number, b: Block) =>
    onChange(blocks.map((bb, idx) => (idx === i ? b : bb)));
  const remove = (i: number) => onChange(blocks.filter((_, idx) => idx !== i));
  const add = (type: Block["type"]) => onChange([...blocks, emptyBlock(type)]);
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= blocks.length) return;
    const next = [...blocks];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  // A conditional added here would sit at depth + 1, so stop offering the
  // button once that would exceed what the backend accepts.
  const canNest = depth + 1 < MAX_CONDITIONAL_NESTING_DEPTH;
  const addable = (
    canNest ? (["title", "text", "cta", "list", "conditional"] as const) : (["title", "text", "cta", "list"] as const)
  ) satisfies readonly Block["type"][];

  return (
    <div className="space-y-3">
      {blocks.map((b, i) => {
        const issues = blockIssues(b);
        return (
        <div
          key={i}
          className={`rounded-md border bg-white p-3 shadow-sm ${
            issues.length ? "border-amber-300" : "border-gray-200"
          }`}
        >
          {issues.length > 0 && (
            <div className="mb-2 rounded bg-amber-50 px-2 py-1 text-xs text-amber-800">
              ⚠ {issues.join(" · ")}
            </div>
          )}
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className={`rounded px-2 py-0.5 text-xs font-medium ${
                  b.type === "conditional"
                    ? "bg-purple-100 text-purple-700"
                    : "bg-indigo-100 text-indigo-700"
                }`}
              >
                {b.type}
              </span>
              {/* Conditional blocks have no container — see api/types.ts. */}
              {b.type !== "conditional" && (
                <label className="flex items-center gap-1 text-xs text-gray-600">
                  <input
                    type="checkbox"
                    checked={b.container.highlight}
                    onChange={(e) =>
                      update(i, {
                        ...b,
                        container: { ...b.container, highlight: e.target.checked },
                      } as ContainerBlock)
                    }
                  />
                  highlight
                </label>
              )}
            </div>
            <div className="flex items-center gap-1 text-xs">
              <button className="px-2 py-0.5 hover:bg-gray-100 rounded" onClick={() => move(i, -1)} disabled={i === 0}>
                ↑
              </button>
              <button
                className="px-2 py-0.5 hover:bg-gray-100 rounded"
                onClick={() => move(i, 1)}
                disabled={i === blocks.length - 1}
              >
                ↓
              </button>
              <button
                className="px-2 py-0.5 text-red-600 hover:bg-red-50 rounded"
                onClick={() => remove(i)}
              >
                remove
              </button>
            </div>
          </div>
          <BlockFields block={b} depth={depth} onChange={(next) => update(i, next)} />
        </div>
        );
      })}
      <div className="flex flex-wrap gap-2 text-sm">
        <span className="text-gray-500">add block:</span>
        {addable.map((t) => (
          <button
            key={t}
            className="rounded border border-gray-300 bg-white px-2 py-0.5 hover:bg-gray-50"
            onClick={() => add(t)}
          >
            + {t}
          </button>
        ))}
        {!canNest && (
          <span className="text-xs text-gray-400">
            max conditional nesting ({MAX_CONDITIONAL_NESTING_DEPTH}) reached
          </span>
        )}
      </div>
    </div>
  );
}

function BlockFields({
  block,
  onChange,
  depth,
}: {
  block: Block;
  onChange: (b: Block) => void;
  depth: number;
}) {
  switch (block.type) {
    case "text":
    case "title":
      return (
        <textarea
          className="w-full rounded border border-gray-300 px-2 py-1 text-sm font-mono"
          rows={block.type === "text" ? 3 : 2}
          value={block.content}
          onChange={(e) => onChange({ ...block, content: sanitize(e.target.value) })}
        />
      );
    case "cta":
      return (
        <div className="grid grid-cols-2 gap-2">
          <input
            className="rounded border border-gray-300 px-2 py-1 text-sm"
            placeholder="button text"
            value={block.text}
            onChange={(e) => onChange({ ...block, text: sanitize(e.target.value) })}
          />
          <input
            className="rounded border border-gray-300 px-2 py-1 text-sm"
            placeholder="https://link"
            value={block.link}
            onChange={(e) => onChange({ ...block, link: sanitize(e.target.value) })}
          />
        </div>
      );
    case "list":
      return (
        <div className="space-y-2">
          <input
            className="w-full rounded border border-gray-300 px-2 py-1 text-sm"
            placeholder="list title"
            value={block.title}
            onChange={(e) => onChange({ ...block, title: sanitize(e.target.value) })}
          />
          {block.items.map((it, idx) => (
            <div key={idx} className="flex gap-2">
              <input
                className="flex-1 rounded border border-gray-300 px-2 py-1 text-sm"
                value={it}
                onChange={(e) =>
                  onChange({
                    ...block,
                    items: block.items.map((x, i) =>
                      i === idx ? sanitize(e.target.value) : x,
                    ),
                  })
                }
              />
              <button
                className="text-xs text-red-600 hover:bg-red-50 px-2 rounded"
                onClick={() =>
                  onChange({ ...block, items: block.items.filter((_, i) => i !== idx) })
                }
              >
                remove
              </button>
            </div>
          ))}
          <button
            className="text-xs rounded border border-gray-300 bg-white px-2 py-0.5 hover:bg-gray-50"
            onClick={() => onChange({ ...block, items: [...block.items, ""] })}
          >
            + item
          </button>
        </div>
      );
    case "conditional":
      return (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-gray-500">show when</span>
            <input
              className="flex-1 rounded border border-gray-300 px-2 py-1 text-sm font-mono"
              placeholder="variable_name"
              value={block.condition}
              // A bare variable name, not a {{ }} placeholder — sanitize() would
              // not help here and the value must stay newline-free anyway.
              onChange={(e) => onChange({ ...block, condition: e.target.value.trim() })}
            />
            <span className="font-mono text-xs text-gray-500">is "true"</span>
          </div>
          <div className="rounded border-l-2 border-purple-300 bg-purple-50/40 py-2 pl-3 pr-2">
            <BlockEditor
              blocks={block.blocks}
              depth={depth + 1}
              onChange={(blocks) => onChange({ ...block, blocks })}
            />
          </div>
        </div>
      );
  }
}
