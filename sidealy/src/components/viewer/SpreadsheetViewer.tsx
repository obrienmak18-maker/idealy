import { Download, Search } from "lucide-react";
import type React from "react";
import { useMemo, useState } from "react";
import type { Artifact } from "../../types";

interface SpreadsheetViewerProps {
  artifact: Artifact;
}

export const SpreadsheetViewer: React.FC<SpreadsheetViewerProps> = ({
  artifact,
}) => {
  const [query, setQuery] = useState("");

  // Parse CSV/TSV or markdown table into headers & rows
  const { headers, rows } = useMemo(() => {
    const raw = artifact.content || "";
    const lines = raw.split("\n").filter((l) => l.trim().length > 0);
    if (lines.length === 0) return { headers: [], rows: [] };

    // Check if markdown table (| col1 | col2 |)
    if (lines[0].includes("|")) {
      const parsePipeLine = (line: string) =>
        line
          .split("|")
          .slice(1, -1)
          .map((c) => c.trim());
      const headerRow = parsePipeLine(lines[0]);
      const dataRows: string[][] = [];
      for (let i = 1; i < lines.length; i++) {
        // Skip separator row (|---|---|)
        if (lines[i].includes("---")) continue;
        dataRows.push(parsePipeLine(lines[i]));
      }
      return { headers: headerRow, rows: dataRows };
    }

    // Comma or Tab separated
    const delimiter = lines[0].includes("\t") ? "\t" : ",";
    const parseCsvLine = (line: string) => {
      // Basic CSV parser
      const regex = /(".*?"|[^",\t]+)(?=\s*[,\\t]|\s*$)/g;
      const matches = line.match(regex);
      if (matches) {
        return matches.map((c) => c.replace(/^"|"$/g, "").trim());
      }
      return line.split(delimiter).map((c) => c.trim());
    };

    const headerRow = parseCsvLine(lines[0]);
    const dataRows = lines.slice(1).map(parseCsvLine);
    return { headers: headerRow, rows: dataRows };
  }, [artifact.content]);

  // Filter rows
  const filteredRows = useMemo(() => {
    if (!query.trim()) return rows;
    const q = query.toLowerCase();
    return rows.filter((r) => r.some((cell) => cell.toLowerCase().includes(q)));
  }, [query, rows]);

  const handleExportCsv = () => {
    const content = [
      headers.join(","),
      ...rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")),
    ].join("\n");
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${artifact.title || "export"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[var(--dsw-alias-bg-base)]">
      {/* Sub-toolbar */}
      <div className="flex h-11 items-center justify-between border-b border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] px-4 text-xs">
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--dsw-alias-label-tertiary)]" />
            <input
              aria-label="Filtrer les lignes"
              className="h-7 w-48 sm:w-64 rounded-lg border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-2)] pl-8 pr-2.5 text-[11px] text-[var(--dsw-alias-label-primary)] placeholder:text-[var(--dsw-alias-label-caption)] focus:outline-none focus:border-[var(--idealy-teal-petrol)]"
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrer les lignes…"
              type="text"
              value={query}
            />
          </div>
          <span className="font-mono text-[11px] text-[var(--dsw-alias-label-tertiary)]">
            {filteredRows.length} {filteredRows.length > 1 ? "lignes" : "ligne"} · {headers.length} colonnes
          </span>
        </div>

        <button
          className="flex items-center gap-1.5 rounded-lg border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-2)] px-2.5 py-1 text-xs font-medium text-[var(--dsw-alias-label-secondary)] hover:text-[var(--dsw-alias-label-primary)] transition-colors"
          onClick={handleExportCsv}
          type="button"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Exporter CSV</span>
        </button>
      </div>

      {/* Spreadsheet Data Grid */}
      <div className="flex-1 overflow-auto">
        <table className="w-full border-collapse text-left text-xs font-mono">
          <thead className="sticky top-0 z-10 bg-[var(--dsw-alias-bg-layer-2)] border-b border-[var(--dsw-alias-border-l2)] shadow-xs">
            <tr>
              <th className="w-12 px-3 py-2 text-center text-[10px] text-[var(--dsw-alias-label-tertiary)] border-r border-[var(--dsw-alias-border-l1)] select-none">
                #
              </th>
              {headers.map((h, i) => (
                <th
                  className="px-3 py-2 font-semibold text-[var(--dsw-alias-label-primary)] border-r border-[var(--dsw-alias-border-l1)]"
                  key={i}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--dsw-alias-border-l1)]/50">
            {filteredRows.map((row, rIdx) => (
              <tr
                className="hover:bg-[var(--dsw-alias-interactive-bg-hover)]/60 transition-colors"
                key={rIdx}
              >
                <td className="w-12 px-3 py-1.5 text-center text-[10px] text-[var(--dsw-alias-label-caption)] bg-[var(--dsw-alias-bg-layer-1)] border-r border-[var(--dsw-alias-border-l1)] select-none">
                  {rIdx + 1}
                </td>
                {row.map((cell, cIdx) => (
                  <td
                    className="px-3 py-1.5 text-[var(--dsw-alias-label-secondary)] border-r border-[var(--dsw-alias-border-l1)] truncate max-w-xs"
                    key={cIdx}
                    title={cell}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
            {filteredRows.length === 0 && (
              <tr>
                <td
                  className="py-12 text-center text-xs text-[var(--dsw-alias-label-tertiary)]"
                  colSpan={headers.length + 1}
                >
                  Aucune donnée trouvée.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
