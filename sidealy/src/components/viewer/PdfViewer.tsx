import {
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
} from "lucide-react";
import type React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Artifact } from "../../types";

interface PdfViewerProps {
  artifact: Artifact;
}

type PdfDocument = {
  numPages: number;
  getPage: (pageNumber: number) => Promise<{
    getViewport: (options: { scale: number }) => { width: number; height: number };
    render: (options: {
      canvasContext: CanvasRenderingContext2D;
      viewport: { width: number; height: number };
    }) => { promise: Promise<void>; cancel: () => void };
  }>;
  destroy?: () => Promise<void>;
};

type PdfLoadingTask = {
  promise: Promise<PdfDocument>;
  destroy?: () => Promise<void>;
};

const PDF_EOF = "%%EOF";

function isPdfDataUri(value: string): boolean {
  return /^data:application\/pdf(?:;[^,]*)?,/i.test(value);
}

function pdfUrl(value: string, artifact: Artifact): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (isPdfDataUri(trimmed) || /^blob:/i.test(trimmed)) return trimmed;

  try {
    const parsed = new URL(trimmed, window.location.href);
    const isWebUrl = parsed.protocol === "http:" || parsed.protocol === "https:";
    const pathLooksLikePdf = /\.pdf$/i.test(parsed.pathname);
    const declaredPdf = artifact.mimeType?.toLowerCase() === "application/pdf";
    return isWebUrl && (pathLooksLikePdf || declaredPdf) ? parsed.href : null;
  } catch {
    return null;
  }
}

function base64Bytes(value: string): Uint8Array | null {
  const normalized = value.replace(/\s+/g, "");
  if (!normalized || !/^[A-Za-z0-9+/]*={0,2}$/.test(normalized)) return null;
  try {
    const decoded = window.atob(normalized);
    return Uint8Array.from(decoded, (character) => character.charCodeAt(0));
  } catch {
    return null;
  }
}

function hasPdfEnvelope(bytes: Uint8Array): boolean {
  const prefix = new TextDecoder("latin1").decode(bytes.slice(0, 1024));
  const suffix = new TextDecoder("latin1").decode(bytes.slice(-2048));
  return /%PDF-\d\.\d/.test(prefix) && suffix.includes(PDF_EOF);
}

function pdfBytes(artifact: Artifact): Uint8Array | null {
  const content = artifact.content.trim();
  if (!content) return null;

  if (isPdfDataUri(content)) {
    const comma = content.indexOf(",");
    const header = content.slice(0, comma);
    const payload = content.slice(comma + 1);
    let bytes: Uint8Array | null;
    try {
      bytes = /;base64/i.test(header)
        ? base64Bytes(payload)
        : Uint8Array.from(new TextEncoder().encode(decodeURIComponent(payload)));
    } catch {
      return null;
    }
    return bytes && hasPdfEnvelope(bytes) ? bytes : null;
  }

  if (/%PDF-\d\.\d/.test(content.slice(0, 1024))) {
    // Inline PDF artifact strings are stored byte-preserving as Latin-1.
    const bytes = Uint8Array.from(content, (character) => character.charCodeAt(0) & 0xff);
    return hasPdfEnvelope(bytes) ? bytes : null;
  }

  if (artifact.mimeType?.toLowerCase() === "application/pdf") {
    const bytes = base64Bytes(content);
    return bytes && hasPdfEnvelope(bytes) ? bytes : null;
  }

  return null;
}

export const PdfViewer: React.FC<PdfViewerProps> = ({ artifact }) => {
  const directSource = useMemo(() => {
    if (!artifact.url) return null;
    return pdfUrl(artifact.url, artifact);
  }, [artifact.mimeType, artifact.url]);
  const inlineBytes = useMemo(() => pdfBytes(artifact), [artifact.content, artifact.mimeType]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderTaskRef = useRef<{ cancel: () => void } | null>(null);
  const documentRef = useRef<PdfDocument | null>(null);
  const [documentVersion, setDocumentVersion] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageWidth, setPageWidth] = useState(0);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let loadingTask: PdfLoadingTask | null = null;
    const previousDocument = documentRef.current;
    documentRef.current = null;
    setDocumentVersion((version) => version + 1);
    setPageNumber(1);
    setLoading(true);
    setRendering(false);
    setError(null);

    if (!inlineBytes && !directSource) {
      setLoading(false);
      setError("Le contenu reçu ne contient pas de fichier PDF lisible.");
      void previousDocument?.destroy?.();
      return () => {
        active = false;
      };
    }

    void (async () => {
      try {
        const [pdfjs, workerUrl] = await Promise.all([
          import("pdfjs-dist"),
          import("pdfjs-dist/build/pdf.worker.min.mjs?url"),
        ]);
        if (!active) return;
        pdfjs.GlobalWorkerOptions.workerSrc = workerUrl.default;
        const task = pdfjs.getDocument(
          inlineBytes ? { data: Uint8Array.from(inlineBytes) } : { url: directSource! },
        ) as unknown as PdfLoadingTask;
        loadingTask = task;
        const loadedDocument = await task.promise;
        if (!active) {
          await loadedDocument.destroy?.();
          return;
        }
        documentRef.current = loadedDocument;
        setDocumentVersion((version) => version + 1);
        setPageNumber(1);
      } catch {
        if (active) setError("Le lecteur n’a pas pu ouvrir ce fichier PDF.");
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
      renderTaskRef.current?.cancel();
      renderTaskRef.current = null;
      void loadingTask?.destroy?.();
      void previousDocument?.destroy?.();
    };
  }, [directSource, inlineBytes]);

  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const measure = () => setPageWidth(Math.max(0, container.clientWidth - 32));
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const documentProxy = documentRef.current;
  const pageCount = documentProxy?.numPages ?? 0;

  useEffect(() => {
    const activeDocument = documentRef.current;
    const canvas = canvasRef.current;
    if (!activeDocument || !canvas || !pageWidth || pageNumber > activeDocument.numPages) return;

    let active = true;
    let renderTask: { promise: Promise<void>; cancel: () => void } | null = null;
    setRendering(true);
    setError(null);

    void activeDocument.getPage(pageNumber).then((page) => {
      if (!active) return;
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(pageWidth / baseViewport.width, 1.5);
      const viewport = page.getViewport({ scale });
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(viewport.width * pixelRatio);
      canvas.height = Math.floor(viewport.height * pixelRatio);
      canvas.style.width = `${Math.floor(viewport.width)}px`;
      canvas.style.height = `${Math.floor(viewport.height)}px`;

      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas 2D context is unavailable");
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      renderTask = page.render({ canvasContext: context, viewport });
      renderTaskRef.current = renderTask;
      return renderTask.promise;
    }).then(() => {
      if (active) setRendering(false);
    }).catch((renderError: unknown) => {
      if (!active) return;
      if (!(renderError instanceof Error && renderError.name === "RenderingCancelledException")) {
        setError("Cette page PDF n’a pas pu être rendue.");
      }
      setRendering(false);
    });

    return () => {
      active = false;
      renderTask?.cancel();
      if (renderTaskRef.current === renderTask) renderTaskRef.current = null;
    };
  }, [documentVersion, pageNumber, pageWidth]);

  if (error && !documentRef.current) {
    return <PdfUnavailable title={artifact.title} message={error} />;
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[var(--dsw-alias-bg-base)]">
      <div className="flex h-10 shrink-0 items-center justify-center gap-3 border-b border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] px-3">
        <button
          aria-label="Previous page"
          className="grid h-7 w-7 place-items-center rounded-md text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] disabled:opacity-40"
          disabled={pageNumber <= 1 || loading}
          onClick={() => setPageNumber((current) => Math.max(1, current - 1))}
          type="button"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span aria-live="polite" className="min-w-20 text-center text-xs text-[var(--dsw-alias-label-secondary)]">
          {loading ? "Opening…" : pageCount ? `${pageNumber} / ${pageCount}` : "PDF"}
        </span>
        <button
          aria-label="Next page"
          className="grid h-7 w-7 place-items-center rounded-md text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] disabled:opacity-40"
          disabled={pageNumber >= pageCount || loading}
          onClick={() => setPageNumber((current) => Math.min(pageCount, current + 1))}
          type="button"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div ref={scrollRef} className="relative flex-1 overflow-auto p-4">
        {loading || rendering ? (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
            <div className="flex items-center gap-2 rounded-full bg-[var(--dsw-alias-bg-layer-2)] px-3 py-2 text-xs text-[var(--dsw-alias-label-secondary)] shadow-lg">
              <LoaderCircle className="h-4 w-4 animate-spin" />
              <span>{loading ? "Loading PDF…" : "Rendering page…"}</span>
            </div>
          </div>
        ) : null}
        {error ? (
          <div role="alert" className="mx-auto mt-8 max-w-md rounded-xl border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] p-4 text-center text-sm text-[var(--dsw-alias-label-secondary)]">
            {error}
          </div>
        ) : null}
        <div className="flex min-h-full justify-center">
          <canvas
            ref={canvasRef}
            aria-label={`${artifact.title}, page ${pageNumber} sur ${pageCount || "…"}`}
            className="h-fit max-w-full bg-white shadow-[0_12px_48px_rgba(0,0,0,.32)]"
            role="img"
          />
        </div>
      </div>
    </div>
  );
};

const PdfUnavailable: React.FC<{ message: string; title: string }> = ({ message, title }) => (
  <div
    aria-label={`Aperçu PDF indisponible : ${title}`}
    className="flex h-full w-full items-center justify-center overflow-auto bg-[var(--dsw-alias-bg-base)] p-6"
    role="status"
  >
    <div className="max-w-lg rounded-2xl border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] p-6 text-center shadow-xl">
      <p className="text-sm font-semibold text-[var(--dsw-alias-label-primary)]">
        Aperçu PDF indisponible
      </p>
      <p className="mt-2 text-sm leading-relaxed text-[var(--dsw-alias-label-secondary)]">{message}</p>
      <p className="mt-3 truncate text-xs text-[var(--dsw-alias-label-tertiary)]">{title}</p>
    </div>
  </div>
);
