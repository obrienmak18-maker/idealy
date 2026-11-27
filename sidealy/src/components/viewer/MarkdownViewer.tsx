import { Check, Copy, Eye, FileCode2 } from "lucide-react";
import React, { type ElementType } from "react";
import { useState } from "react";
import type { Artifact } from "../../types";

interface MarkdownViewerProps {
  artifact: Artifact;
}

function safeMarkdownUrl(value: string, isImage: boolean): string | null {
  const candidate = value.trim();
  if (isImage && /^data:image\/(?:png|jpe?g|gif|webp|avif);base64,[a-z0-9+/=\s]+$/i.test(candidate)) {
    return candidate;
  }
  try {
    const parsed = new URL(candidate, window.location.href);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.href;
    if (!isImage && parsed.protocol === "mailto:") return parsed.href;
  } catch {
    return null;
  }
  return null;
}

export const MarkdownViewer: React.FC<MarkdownViewerProps> = ({ artifact }) => {
  const [viewMode, setViewMode] = useState<"rendered" | "source">("rendered");
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(artifact.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  const renderFormattedMarkdown = (raw: string): React.ReactNode[] => {
    const lines = raw.replace(/\r\n?/g, "\n").split("\n");
    const blocks: React.ReactNode[] = [];
    let index = 0;

    const renderInline = (source: string, keyPrefix: string): React.ReactNode[] => {
      const token = /(!?\[[^\]]*\]\([^\s)]+(?:\s+"[^"]*")?\)|\*\*[^*]+\*\*|(?<!\*)\*[^*]+\*(?!\*)|`[^`]+`)/g;
      const nodes: React.ReactNode[] = [];
      let cursor = 0;
      let match: RegExpExecArray | null;
      let part = 0;
      while ((match = token.exec(source))) {
        if (match.index > cursor) nodes.push(source.slice(cursor, match.index));
        const value = match[0];
        const key = `${keyPrefix}-${part++}`;
        const media = /^(!?)\[([^\]]*)\]\(([^\s)]+)(?:\s+"([^"]*)")?\)$/.exec(value);
        if (media) {
          const href = safeMarkdownUrl(media[3], media[1] === "!");
          if (!href) {
            nodes.push(media[2]);
          } else if (media[1] === "!") {
            nodes.push(<img alt={media[2]} className="my-4 max-h-[32rem] max-w-full rounded-xl border border-[var(--dsw-alias-border-l1)] object-contain" key={key} loading="lazy" src={href} title={media[4]} />);
          } else {
            nodes.push(<a className="text-[var(--idealy-teal-petrol)] underline underline-offset-2 hover:opacity-80" href={href} key={key} rel="noreferrer" target="_blank" title={media[4]}>{renderInline(media[2], key)}</a>);
          }
        } else if (value.startsWith("**")) {
          nodes.push(<strong className="font-semibold text-[var(--dsw-alias-label-primary)]" key={key}>{renderInline(value.slice(2, -2), key)}</strong>);
        } else if (value.startsWith("*")) {
          nodes.push(<em key={key}>{renderInline(value.slice(1, -1), key)}</em>);
        } else {
          nodes.push(<code className="rounded bg-[var(--dsw-alias-bg-layer-2)] px-1.5 py-0.5 font-mono text-[0.9em] text-[var(--dsw-alias-label-primary)]" key={key}>{value.slice(1, -1)}</code>);
        }
        cursor = match.index + value.length;
      }
      if (cursor < source.length) nodes.push(source.slice(cursor));
      return nodes;
    };

    while (index < lines.length) {
      const line = lines[index];
      const trimmed = line.trim();
      if (!trimmed) { index += 1; continue; }

      const fence = /^\s*```\s*([\w.+-]*)\s*$/.exec(line);
      if (fence) {
        const code: string[] = [];
        index += 1;
        while (index < lines.length && !/^\s*```\s*$/.test(lines[index])) code.push(lines[index++]);
        if (index < lines.length) index += 1;
        blocks.push(<pre className="my-4 overflow-x-auto rounded-xl border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-2)] p-4 text-xs leading-relaxed text-[var(--dsw-alias-label-primary)]" key={`code-${index}`}><code className="font-mono" data-language={fence[1] || undefined}>{code.join("\n")}</code></pre>);
        continue;
      }

      const heading = /^(#{1,6})\s+(.+?)\s*#*$/.exec(trimmed);
      if (heading) {
        const Tag = `h${heading[1].length}` as ElementType;
        blocks.push(<Tag className={`mt-6 mb-2 font-semibold tracking-tight text-[var(--dsw-alias-label-primary)] ${heading[1].length === 1 ? "border-b border-[var(--dsw-alias-border-l1)] pb-2 text-2xl" : heading[1].length === 2 ? "text-xl" : "text-base"}`} key={`heading-${index}`}>{renderInline(heading[2], `heading-${index}`)}</Tag>);
        index += 1;
        continue;
      }

      if (trimmed.startsWith("|") && index + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[index + 1])) {
        const parseRow = (value: string) => value.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
        const headers = parseRow(line);
        index += 2;
        const rows: string[][] = [];
        while (index < lines.length && lines[index].trim().startsWith("|")) rows.push(parseRow(lines[index++]));
        blocks.push(<div className="my-4 overflow-x-auto rounded-xl border border-[var(--dsw-alias-border-l1)]" key={`table-${index}`}><table className="min-w-full border-collapse text-left text-sm"><thead className="bg-[var(--dsw-alias-bg-layer-2)]"><tr>{headers.map((cell, cellIndex) => <th className="border-b border-[var(--dsw-alias-border-l1)] px-3 py-2 font-semibold text-[var(--dsw-alias-label-primary)]" key={cellIndex}>{renderInline(cell, `th-${index}-${cellIndex}`)}</th>)}</tr></thead><tbody>{rows.map((row, rowIndex) => <tr className="border-b border-[var(--dsw-alias-border-l1)] last:border-0" key={rowIndex}>{headers.map((_, cellIndex) => <td className="px-3 py-2 align-top text-[var(--dsw-alias-label-secondary)]" key={cellIndex}>{renderInline(row[cellIndex] || "", `td-${index}-${rowIndex}-${cellIndex}`)}</td>)}</tr>)}</tbody></table></div>);
        continue;
      }

      if (trimmed.startsWith(">")) {
        const quote: string[] = [];
        while (index < lines.length && lines[index].trim().startsWith(">")) quote.push(lines[index++].trim().replace(/^>\s?/, ""));
        blocks.push(<blockquote className="my-3 rounded-r-lg border-l-3 border-[var(--idealy-teal-petrol)] bg-[var(--idealy-teal-bg)]/20 px-3.5 py-2 text-sm italic text-[var(--dsw-alias-label-secondary)]" key={`quote-${index}`}>{quote.map((entry, quoteIndex) => <p key={quoteIndex}>{renderInline(entry, `quote-${index}-${quoteIndex}`)}</p>)}</blockquote>);
        continue;
      }

      const list = /^\s*(?:([-+*])|(\d+)\.)\s+(.+)$/.exec(line);
      if (list) {
        const ordered = Boolean(list[2]);
        const items: string[] = [];
        while (index < lines.length) {
          const item = /^\s*(?:([-+*])|(\d+)\.)\s+(.+)$/.exec(lines[index]);
          if (!item || Boolean(item[2]) !== ordered) break;
          items.push(item[3]);
          index += 1;
        }
        const ListTag = ordered ? "ol" : "ul";
        blocks.push(<ListTag className={`my-3 space-y-1 pl-6 text-sm leading-relaxed text-[var(--dsw-alias-label-secondary)] ${ordered ? "list-decimal" : "list-disc"}`} key={`list-${index}`}>{items.map((item, itemIndex) => <li key={itemIndex}>{renderInline(item, `list-${index}-${itemIndex}`)}</li>)}</ListTag>);
        continue;
      }

      const paragraph = [line];
      index += 1;
      while (index < lines.length && lines[index].trim() && !/^(\s*```|\s*#{1,6}\s|\s*>|\s*(?:[-+*]|\d+\.)\s)/.test(lines[index]) && !(lines[index].trim().startsWith("|") && index + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[index + 1]))) paragraph.push(lines[index++]);
      blocks.push(<p className="my-2 text-sm leading-relaxed text-[var(--dsw-alias-label-secondary)] md:text-[15px]" key={`paragraph-${index}`}>{paragraph.map((entry, paragraphIndex) => <React.Fragment key={paragraphIndex}>{paragraphIndex > 0 && <br />}{renderInline(entry, `paragraph-${index}-${paragraphIndex}`)}</React.Fragment>)}</p>);
    }
    return blocks;
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[var(--dsw-alias-bg-base)]">
      {/* Sub-toolbar */}
      <div className="flex h-10 items-center justify-between border-b border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] px-4">
        {/* Toggle Mode */}
        <div className="flex items-center gap-1 rounded-lg bg-[var(--dsw-alias-bg-layer-2)] p-0.5 border border-[var(--dsw-alias-border-l1)]">
          <button
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              viewMode === "rendered"
                ? "bg-[var(--dsw-alias-bg-layer-1)] text-[var(--dsw-alias-label-primary)] shadow-xs"
                : "text-[var(--dsw-alias-label-tertiary)] hover:text-[var(--dsw-alias-label-secondary)]"
            }`}
            onClick={() => setViewMode("rendered")}
            type="button"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Document mis en forme</span>
          </button>
          <button
            className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              viewMode === "source"
                ? "bg-[var(--dsw-alias-bg-layer-1)] text-[var(--dsw-alias-label-primary)] shadow-xs"
                : "text-[var(--dsw-alias-label-tertiary)] hover:text-[var(--dsw-alias-label-secondary)]"
            }`}
            onClick={() => setViewMode("source")}
            type="button"
          >
            <FileCode2 className="h-3.5 w-3.5" />
            <span>Source Markdown</span>
          </button>
        </div>

        {/* Copy text */}
        <button
          className="flex items-center gap-1.5 rounded-lg border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-2)] px-2.5 py-1 text-xs font-medium text-[var(--dsw-alias-label-secondary)] hover:text-[var(--dsw-alias-label-primary)] transition-colors"
          onClick={handleCopy}
          type="button"
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-emerald-500" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
          <span>{copied ? "Copié !" : "Copier le texte"}</span>
        </button>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-auto p-6 md:p-10 max-w-4xl mx-auto w-full">
        {viewMode === "rendered" ? (
          <article className="prose prose-invert max-w-none space-y-2">
            {renderFormattedMarkdown(artifact.content)}
          </article>
        ) : (
          <pre className="font-mono text-xs md:text-sm leading-relaxed text-[#c9d1d9] bg-[#0d1117] p-5 rounded-2xl border border-white/10 overflow-auto whitespace-pre-wrap">
            {artifact.content}
          </pre>
        )}
      </div>
    </div>
  );
};
