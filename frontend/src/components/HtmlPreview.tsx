import { Fragment, useState } from "react";
import type { ReactNode } from "react";
import type { Block } from "@/api/types";

/**
 * Inline tags the preview renders as real markup. Everything else — including
 * any tag with attributes — is shown as literal text, so the preview can never
 * inject arbitrary HTML and typos stay visible to the author.
 */
const INLINE_TAGS: Record<string, "strong" | "em" | "u" | "s"> = {
  strong: "strong",
  b: "strong",
  em: "em",
  i: "em",
  u: "u",
  s: "s",
  strike: "s",
  del: "s",
};

type InlineNode = string | { tag: string; children: InlineNode[] };

/** Bare tags only: `<strong>`, `</strong>`, `<br>`, `<br/>`. */
const TAG_TOKEN = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\s*\/?>/g;

function parseInline(s: string): InlineNode[] {
  const root: InlineNode[] = [];
  const stack: InlineNode[][] = [root];
  const open: string[] = [];
  const push = (n: InlineNode) => stack[stack.length - 1].push(n);

  let last = 0;
  let m: RegExpExecArray | null;
  TAG_TOKEN.lastIndex = 0;
  while ((m = TAG_TOKEN.exec(s)) !== null) {
    const [raw, slash, rawTag] = m;
    if (m.index > last) push(s.slice(last, m.index));
    last = m.index + raw.length;

    const tag = rawTag.toLowerCase();
    if (tag === "br") {
      push({ tag: "br", children: [] });
    } else if (!(tag in INLINE_TAGS)) {
      push(raw); // unsupported tag → literal text
    } else if (!slash) {
      const node: InlineNode = { tag, children: [] };
      push(node);
      stack.push(node.children);
      open.push(tag);
    } else if (open[open.length - 1] === tag) {
      open.pop();
      stack.pop();
    } else {
      push(raw); // stray or mismatched close → literal text
    }
  }
  if (last < s.length) push(s.slice(last));
  // Unclosed tags simply keep their remaining siblings as children.
  return root;
}

function renderNodes(nodes: InlineNode[]): ReactNode {
  return nodes.map((n, i) => {
    if (typeof n === "string") return <Fragment key={i}>{n}</Fragment>;
    if (n.tag === "br") return <br key={i} />;
    const El = INLINE_TAGS[n.tag];
    return <El key={i}>{renderNodes(n.children)}</El>;
  });
}

/** Render block text: real line breaks for <br>, real markup for inline tags. */
function withBreaks(s: string): ReactNode {
  return renderNodes(parseInline(s));
}

/** Every condition name in the tree, in document order, deduped. */
function collectConditions(blocks: Block[]): string[] {
  const out: string[] = [];
  const walk = (bs: Block[]) => {
    for (const b of bs) {
      if (b.type !== "conditional") continue;
      const name = b.condition.trim();
      if (name && !out.includes(name)) out.push(name);
      walk(b.blocks);
    }
  };
  walk(blocks);
  return out;
}

/** `on` maps condition name -> whether its children are shown in this preview. */
function renderBlock(b: Block, i: number, on: Record<string, boolean>) {
  if (b.type === "conditional") {
    const name = b.condition.trim();
    // Unset toggles default to shown, matching the toggle bar's initial state.
    const shown = name ? on[name] !== false : true;
    return (
      <div key={i} className="mb-3 rounded border border-dashed border-purple-300 p-2">
        <div className="mb-2 font-mono text-[11px] text-purple-600">
          if {name || "(unset)"} == "true"
        </div>
        {shown ? (
          <div>{b.blocks.map((child, idx) => renderBlock(child, idx, on))}</div>
        ) : (
          <div className="text-xs italic text-gray-400">
            hidden ({b.blocks.length} block{b.blocks.length === 1 ? "" : "s"})
          </div>
        )}
      </div>
    );
  }

  const wrap = (children: React.ReactNode) => (
    <div
      key={i}
      className={`mb-3 ${b.container?.highlight ? "rounded bg-gray-100 p-3" : ""}`}
    >
      {children}
    </div>
  );
  switch (b.type) {
    case "title":
      return wrap(<h2 className="text-xl font-semibold">{withBreaks(b.content)}</h2>);
    case "text":
      return wrap(<p className="leading-relaxed">{withBreaks(b.content)}</p>);
    case "cta":
      return wrap(
        <a
          href={b.link}
          target="_blank"
          rel="noreferrer"
          className="inline-block rounded bg-indigo-600 px-4 py-2 text-white text-sm hover:bg-indigo-700"
        >
          {b.text.trim() ? withBreaks(b.text) : "(button)"}
        </a>,
      );
    case "list":
      return wrap(
        <div>
          {b.title && <h3 className="font-medium mb-1">{withBreaks(b.title)}</h3>}
          <ul className="list-disc pl-5">
            {b.items.map((it, idx) => (
              <li key={idx}>{withBreaks(it)}</li>
            ))}
          </ul>
        </div>,
      );
  }
}

export function HtmlPreview({ subject, blocks }: { subject: string; blocks: Block[] }) {
  // Sparse: only conditions the user has toggled off appear here, so conditions
  // added or renamed after mount still default to shown.
  const [on, setOn] = useState<Record<string, boolean>>({});
  const conditions = collectConditions(blocks);

  return (
    <div className="rounded-md border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-3 border-b border-gray-100 pb-2 text-xs uppercase text-gray-500">
        Subject
      </div>
      <div className="mb-4 text-base font-semibold">{subject || "(no subject)"}</div>
      {conditions.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded bg-purple-50 px-3 py-2 text-xs">
          <span className="text-purple-700">conditions:</span>
          {conditions.map((name) => (
            <label key={name} className="flex items-center gap-1 font-mono text-gray-700">
              <input
                type="checkbox"
                checked={on[name] !== false}
                onChange={(e) => setOn({ ...on, [name]: e.target.checked })}
              />
              {name}
            </label>
          ))}
        </div>
      )}
      <div>{blocks.map((b, i) => renderBlock(b, i, on))}</div>
    </div>
  );
}
