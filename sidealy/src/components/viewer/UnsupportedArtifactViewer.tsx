import type React from "react";
import type { Artifact } from "../../types";

interface UnsupportedArtifactViewerProps {
  artifact: Artifact;
  format: string;
}

export const UnsupportedArtifactViewer: React.FC<UnsupportedArtifactViewerProps> = ({
  artifact,
  format,
}) => (
  <div
    aria-label={`Aperçu ${format} indisponible : ${artifact.title}`}
    className="flex h-full w-full items-center justify-center overflow-auto bg-[var(--dsw-alias-bg-base)] p-6"
    role="status"
  >
    <div className="max-w-lg rounded-2xl border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-1)] p-6 text-center shadow-xl">
      <p className="text-sm font-semibold text-[var(--dsw-alias-label-primary)]">
        Aperçu {format} indisponible
      </p>
      <p className="mt-2 text-sm leading-relaxed text-[var(--dsw-alias-label-secondary)]">
        Idealy ne peut pas rendre ce format dans l’application. Utilisez les actions de
        téléchargement ou d’ouverture dans l’en-tête pour consulter le fichier d’origine.
      </p>
      <p className="mt-3 truncate text-xs text-[var(--dsw-alias-label-tertiary)]">
        {artifact.title}
      </p>
    </div>
  </div>
);
