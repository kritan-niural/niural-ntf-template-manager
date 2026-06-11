import { Fragment } from "react";
import type { Block } from "@/api/types";

/** Render a string that may contain literal <br> tags as text with real line breaks. */
function withBreaks(s: string) {
  const parts = s.split(/<br\s*\/?>/i);
  return parts.map((part, i) => (
    <Fragment key={i}>
      {part}
      {i < parts.length - 1 && <br />}
    </Fragment>
  ));
}

function renderBlock(b: Block, i: number) {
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
          {withBreaks(b.text) || "(button)"}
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
  return (
    <div className="rounded-md border border-gray-200 bg-white p-4 shadow-sm">
      <div className="mb-3 border-b border-gray-100 pb-2 text-xs uppercase text-gray-500">
        Subject
      </div>
      <div className="mb-4 text-base font-semibold">{subject || "(no subject)"}</div>
      <div>{blocks.map((b, i) => renderBlock(b, i))}</div>
    </div>
  );
}
