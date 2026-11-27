import {
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type React from "react";
import { useEffect, useState } from "react";
import type { Artifact } from "../../types";

interface ImageViewerProps {
  artifact: Artifact;
  onDownload?: () => void;
}

export const ImageViewer: React.FC<ImageViewerProps> = ({
  artifact,
}) => {
  const [scale, setScale] = useState(1);
  const [loadFailed, setLoadFailed] = useState(false);
  const [naturalDimensions, setNaturalDimensions] = useState<{
    height: number;
    width: number;
  } | null>(() => {
    if (artifact.metadata?.dimensions) {
      return artifact.metadata.dimensions as { height: number; width: number };
    }
    return null;
  });

  const imageUrl =
    artifact.url ||
    (/^data:image\//i.test(artifact.content) ? artifact.content : "");

  useEffect(() => {
    setLoadFailed(false);
    setScale(1);
  }, [imageUrl]);

  const handleZoomIn = () => setScale((s) => Math.min(4, s + 0.25));
  const handleZoomOut = () => setScale((s) => Math.max(0.25, s - 0.25));
  const handleResetZoom = () => setScale(1);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#0d0f17]">
      {/* Sub-toolbar */}
      <div className="flex h-10 items-center justify-between border-b border-white/10 bg-[#14161f] px-4 text-xs text-[#9da5b4]">
        {/* Dimensions tag */}
        <div className="flex items-center gap-2">
          {naturalDimensions && (
            <span className="font-mono text-[11px] text-white/70 bg-white/5 px-2 py-0.5 rounded border border-white/10">
              {naturalDimensions.width} × {naturalDimensions.height} px
            </span>
          )}
          <span className="text-[11px] text-white/50">{artifact.title}</span>
        </div>

        {/* Zoom controls */}
        <div className="flex items-center gap-1.5">
          <button
            aria-label="Zoom out"
            className="grid h-7 w-7 place-items-center rounded-lg hover:bg-white/10 hover:text-white transition-colors"
            onClick={handleZoomOut}
            type="button"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            aria-label="Reset zoom"
            className="font-mono text-[11px] px-1.5 text-white/80 hover:text-white"
            onClick={handleResetZoom}
            type="button"
          >
            {Math.round(scale * 100)}%
          </button>
          <button
            aria-label="Zoom in"
            className="grid h-7 w-7 place-items-center rounded-lg hover:bg-white/10 hover:text-white transition-colors"
            onClick={handleZoomIn}
            type="button"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>

          <button
            aria-label="Reset"
            className="grid h-7 w-7 place-items-center rounded-lg hover:bg-white/10 hover:text-white transition-colors ml-1"
            onClick={handleResetZoom}
            title="100%"
            type="button"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Image Canvas with Subtle Checkered Transparency Background */}
      <div className="flex-1 overflow-auto p-4 flex items-center justify-center relative select-none">
        <div
          className="w-full max-w-full transition-transform duration-100 ease-out flex items-center justify-center"
          style={{ transform: `scale(${scale})` }}
        >
          {imageUrl && !loadFailed ? (
            <img
              alt={artifact.title}
              className="block max-h-[80vh] max-w-full object-contain rounded-lg shadow-2xl border border-white/10"
              onLoad={(e) => {
                const img = e.currentTarget;
                if (!naturalDimensions) {
                  setNaturalDimensions({
                    height: img.naturalHeight,
                    width: img.naturalWidth,
                  });
                }
              }}
              onError={() => setLoadFailed(true)}
              src={imageUrl}
            />
          ) : (
            <div className="rounded-xl border border-white/10 bg-white/5 p-8 text-center text-xs text-white/60">
              {imageUrl ? "The image could not be loaded." : "No image source is available for this item."}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
