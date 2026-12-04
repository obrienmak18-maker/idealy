"use client";

import {
  CheckCircle2Icon,
  ExternalLinkIcon,
  LockKeyholeIcon,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import type { ConnectorDefinition } from "@/lib/idealy/connectors";
import { Button } from "../ui/button";
import { getConnectorBrandLogo } from "./brand-logos";
import { ConnectorConnectButton } from "./connector-connect-button";

interface ConnectorCardProps {
  connected: boolean;
  connector: ConnectorDefinition;
  /** "ready" | "checking" | "unavailable" — overall service reachability state */
  connectServiceState?: "ready" | "checking" | "unavailable";
  /** Human-readable reason the connect service is unavailable (if any) */
  connectUnavailableReason?: string | null;
  displayName?: string | null;
  managed: boolean;
  serverStatus?: {
    serverReady?: boolean;
    status?: string;
  } | null;
}

export function ConnectorCard({
  connector,
  connected,
  managed,
  displayName,
  connectServiceState,
  connectUnavailableReason,
  serverStatus,
}: ConnectorCardProps) {
  // No latency badge: /api/connectors/ping returned a random number rather than
  // a real measurement, so any "Xms" shown here would be an invented metric.
  // A connector reports its real state (connected / managed / to configure)
  // and nothing more.

  return (
    <article className="group relative overflow-hidden rounded-2xl border border-outline-variant/70 bg-surface-container-low p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-surface-container-high hover:shadow-md focus-within:border-ring/70">
      <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-primary/0 via-primary/60 to-primary/0 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex size-6 shrink-0 items-center justify-center rounded-md border border-outline-variant/70 bg-surface-container-high p-0.5">
              {getConnectorBrandLogo(
                connector.id || connector.provider,
                "size-4 text-foreground"
              )}
            </div>
            <h3 className="font-semibold text-[15px] text-foreground tracking-tight">
              <Link
                className="hover:text-primary transition-colors"
                href={`/connectors/${connector.id}`}
              >
                {connector.label}
              </Link>
            </h3>

            {connectServiceState === "checking" ? (
              <span className="rounded-full border border-outline-variant px-2.5 py-0.5 text-[11px] text-muted-foreground font-medium">
                Vérification…
              </span>
            ) : connectServiceState === "unavailable" ? (
              <span
                className="rounded-full border border-amber-500/30 bg-amber-500/5 px-2.5 py-0.5 text-[11px] text-amber-700 dark:text-amber-300 font-medium"
                title={connectUnavailableReason ?? undefined}
              >
                Statut indisponible
              </span>
            ) : connected ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                <CheckCircle2Icon className="size-3" /> Connecté
                {displayName ? ` · ${displayName}` : ""}
              </span>
            ) : managed ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/10 px-2.5 py-0.5 text-[11px] font-medium text-sky-600 dark:text-sky-400 border border-sky-500/20">
                <LockKeyholeIcon className="size-3" /> Géré par Idealy
              </span>
            ) : connector.availability === "planned" ? (
              <span className="rounded-full border border-outline-variant px-2.5 py-0.5 text-[11px] text-muted-foreground font-medium">
                Bientôt disponible
              </span>
            ) : serverStatus?.status === "expired" ? (
              <span className="rounded-full border border-amber-500/30 bg-amber-500/5 px-2.5 py-0.5 text-[11px] text-amber-700 dark:text-amber-300 font-medium">
                Reconnexion requise
              </span>
            ) : serverStatus?.serverReady ? (
              <span className="rounded-full border border-outline-variant px-2.5 py-0.5 text-[11px] text-muted-foreground font-medium">
                {connector.auth === "oauth2" ? "À connecter" : "Disponible"}
              </span>
            ) : (
              <span className="rounded-full border border-outline-variant px-2.5 py-0.5 text-[11px] text-muted-foreground font-medium">
                Configuration requise
              </span>
            )}
          </div>

          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {connector.description}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground/80">
            <span className="rounded-md bg-surface-container px-2 py-0.5 font-medium">
              {connector.category.toUpperCase()}
            </span>
            <span>·</span>
            <span>{connector.operations.length} capacités</span>
            <span>·</span>
            <span>
              {connector.auth === "managed"
                ? "Accès serveur sécurisé"
                : "Consentement OAuth"}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {connector.auth === "oauth2" &&
          connector.availability === "configured" ? (
            <ConnectorConnectButton
              label={connector.label}
              provider={connector.provider}
            />
          ) : null}

          {connector.docsUrl ? (
            <Button
              asChild
              className="size-8 text-muted-foreground hover:text-foreground"
              size="icon"
              variant="ghost"
            >
              <a
                aria-label="Documentation externe"
                href={connector.docsUrl}
                rel="noopener noreferrer"
                target="_blank"
              >
                <ExternalLinkIcon className="size-4" />
              </a>
            </Button>
          ) : null}
        </div>
      </div>

      {connector.operations.length > 0 && (
        <div className="mt-4 pt-3.5 border-t border-outline-variant/60 flex flex-wrap gap-1.5">
          {connector.operations.slice(0, 4).map((op) => (
            <span
              className="inline-flex items-center gap-1 rounded-md bg-surface-container px-2 py-0.5 text-[10.5px] text-muted-foreground"
              key={op.id}
            >
              <Sparkles className="size-2.5 text-primary/70" />
              {op.label}
            </span>
          ))}
          {connector.operations.length > 4 && (
            <span className="text-[10.5px] text-muted-foreground self-center">
              +{connector.operations.length - 4} autres
            </span>
          )}
        </div>
      )}
    </article>
  );
}
