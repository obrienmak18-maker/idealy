import {
  ChevronLeft,
  ChevronRight,
  Presentation,
} from "lucide-react";
import type React from "react";
import { useEffect, useMemo, useState } from "react";
import type { Artifact } from "../../types";

interface SlideViewerProps {
  artifact: Artifact;
}

interface ParsedSlide {
  body: string[];
  id: number;
  title: string;
}

function asText(value: unknown): string | null {
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number") return String(value);
  return null;
}

function parseStructuredSlides(raw: string): ParsedSlide[] | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object") return null;
  if (!Array.isArray((value as { slides?: unknown }).slides)) {
    return [{ body: [], id: 1, title: "Presentation preview unavailable" }];
  }

  const slides = (value as { slides: unknown[] }).slides.flatMap((entry, index) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
    const slide = entry as Record<string, unknown>;
    const body: string[] = [];
    for (const key of ["subtitle", "description", "body", "content", "text"]) {
      const text = asText(slide[key]);
      if (text) body.push(text);
    }
    for (const key of ["bullets", "bulletPoints", "points", "items"]) {
      const items = slide[key];
      if (Array.isArray(items)) {
        body.push(...items.flatMap((item) => {
          const text = asText(item);
          return text ? [`• ${text}`] : [];
        }));
      }
    }
    return [{ body, id: index + 1, title: asText(slide.title) || `Slide ${index + 1}` }];
  });
  return slides.length
    ? slides
    : [{ body: [], id: 1, title: "Presentation preview unavailable" }];
}

export const SlideViewer: React.FC<SlideViewerProps> = ({ artifact }) => {
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);

  // Parse structured slide JSON or a simple Markdown/text slide format.
  const slides = useMemo(() => {
    const raw = artifact.content || "";
    // PowerPoint files are ZIP containers; treating their bytes as Markdown
    // produces misleading slide previews. Keep unsupported binary files honest.
    if (/^(?:PK\u0003\u0004|\u0000)/.test(raw) || raw.includes("\u0000")) {
      return [{ body: [], id: 1, title: "Preview unavailable" }];
    }
    const structured = parseStructuredSlides(raw);
    if (structured) return structured;
    const chunks = raw.split(/(?:^|\n)(?:---|<!--\s*slide\s*-->|###?\s+Slide\s+\d+)(?:\n|$)/);
    const parsed = chunks
      .map((c) => c.trim())
      .filter((c) => c.length > 0)
      .map((slideText, idx) => {
        const lines = slideText.split("\n");
        const titleLine = lines.find((l) => l.startsWith("#")) || lines[0] || `Slide ${idx + 1}`;
        const title = titleLine.replace(/^#+\s*/, "");
        const bodyLines = lines.filter((l) => l !== titleLine);
        return {
          body: bodyLines.map((line) => line.trim()).filter(Boolean),
          id: idx + 1,
          title,
        };
      });

    return parsed.length > 0
      ? parsed
      : [
          {
            body: [],
            id: 1,
            title: artifact.title || "Présentation Idealy",
          },
        ];
  }, [artifact.content, artifact.title]);

  const totalSlides = slides.length;
  const activeSlide = slides[currentSlideIndex] || slides[0];
  const hasDisplayableContent = slides.some((slide) => slide.body.length > 0);

  // Keyboard navigation is owned by the Artifact Viewer for closing/fullscreen.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "Space") {
        setCurrentSlideIndex((i) => Math.min(totalSlides - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        setCurrentSlideIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [totalSlides]);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#0a0c14]">
      {/* Top Toolbar */}
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-white/10 bg-[#12141f] px-4 text-xs text-[#9da5b4]">
        <div className="flex items-center gap-2">
          <Presentation className="h-4 w-4 text-[var(--idealy-teal-petrol)]" />
          <span className="font-mono text-[11px] text-white/50 bg-white/5 px-2 py-0.5 rounded border border-white/10">
            Slide {currentSlideIndex + 1} / {totalSlides}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            aria-label="Slide précédente"
            className="grid h-7 w-7 place-items-center rounded-lg hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
            disabled={currentSlideIndex <= 0}
            onClick={() => setCurrentSlideIndex((i) => Math.max(0, i - 1))}
            type="button"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            aria-label="Slide suivante"
            className="grid h-7 w-7 place-items-center rounded-lg hover:bg-white/10 hover:text-white disabled:opacity-30 disabled:pointer-events-none transition-colors"
            disabled={currentSlideIndex >= totalSlides - 1}
            onClick={() => setCurrentSlideIndex((i) => Math.min(totalSlides - 1, i + 1))}
            type="button"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

        </div>
      </div>

      {/* Main Slide Canvas (16:9 Aspect Ratio) */}
      <div className="flex-1 overflow-auto p-4 sm:p-8 flex items-center justify-center">
        <div className="w-full max-w-4xl aspect-[16/9] rounded-2xl bg-gradient-to-br from-[#161926] via-[#10121d] to-[#0a0c14] border border-white/15 p-8 sm:p-12 shadow-2xl flex flex-col justify-between relative overflow-hidden select-none">
          {/* Subtle brand glow in corner */}
          <div className="absolute top-0 right-0 w-80 h-80 bg-[var(--idealy-teal-petrol)]/10 rounded-full blur-3xl pointer-events-none" />

          {/* Slide Header */}
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mb-6">
              {activeSlide.title}
            </h2>
          </div>

          {/* Slide Body */}
          <div className="flex-1 overflow-y-auto space-y-3 text-sm sm:text-base leading-relaxed text-white/80">
            {activeSlide.body.map((line, index) => (
              <p className="whitespace-pre-wrap" key={`${index}-${line.slice(0, 24)}`}>
                {line}
              </p>
            ))}
            {!hasDisplayableContent && (
              <p className="mx-auto max-w-md rounded-xl border border-white/10 bg-white/[0.03] p-5 text-center text-sm text-white/60">
                This presentation format cannot be previewed here. Use the download action to open the original file.
              </p>
            )}
          </div>

        </div>
      </div>

      {/* Bottom Thumbnail Strip */}
      <div className="h-16 shrink-0 border-t border-white/10 bg-[#0d0f17] px-4 flex items-center gap-2 overflow-x-auto">
        {slides.map((s, idx) => (
          <button
            className={`flex flex-col items-center justify-center h-12 w-20 shrink-0 rounded-lg border text-[10px] font-mono transition-all ${
              idx === currentSlideIndex
                ? "border-[var(--idealy-teal-petrol)] bg-[var(--idealy-teal-bg)]/30 text-white font-semibold shadow-xs"
                : "border-white/10 bg-white/5 text-white/50 hover:border-white/20 hover:text-white"
            }`}
            key={s.id}
            onClick={() => setCurrentSlideIndex(idx)}
            type="button"
          >
            <span>Slide {idx + 1}</span>
            <span className="truncate max-w-[65px] text-[9px] text-white/40">
              {s.title}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};
