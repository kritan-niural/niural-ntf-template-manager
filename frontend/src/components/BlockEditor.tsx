import type { Block } from "@/api/types";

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
  }
  return issues;
}

function emptyBlock(type: Block["type"]): Block {
  const container = { highlight: false };
  switch (type) {
    case "text":
      return { type, is_text: true, content: "", container };
    case "title":
      return { type, is_title: true, content: "", container };
    case "cta":
      return { type, is_cta: true, text: "", link: "", container };
    case "list":
      return { type, is_list: true, title: "", items: [""], container };
  }
}

interface Props {
  blocks: Block[];
  onChange: (next: Block[]) => void;
}

export function BlockEditor({ blocks, onChange }: Props) {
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
              <span className="rounded bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700">
                {b.type}
              </span>
              <label className="flex items-center gap-1 text-xs text-gray-600">
                <input
                  type="checkbox"
                  checked={b.container.highlight}
                  onChange={(e) =>
                    update(i, {
                      ...b,
                      container: { ...b.container, highlight: e.target.checked },
                    } as Block)
                  }
                />
                highlight
              </label>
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
          <BlockFields block={b} onChange={(next) => update(i, next)} />
        </div>
        );
      })}
      <div className="flex gap-2 text-sm">
        <span className="text-gray-500">add block:</span>
        {(["title", "text", "cta", "list"] as const).map((t) => (
          <button
            key={t}
            className="rounded border border-gray-300 bg-white px-2 py-0.5 hover:bg-gray-50"
            onClick={() => add(t)}
          >
            + {t}
          </button>
        ))}
      </div>
    </div>
  );
}

function BlockFields({ block, onChange }: { block: Block; onChange: (b: Block) => void }) {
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
  }
}
