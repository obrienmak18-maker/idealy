import {
  AlertTriangle,
  Check,
  LoaderCircle,
  Menu,
  Plug,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import type React from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useApp } from "../context/AppContext";
import {
  type PublicConnectorDefinition,
  toUiConnectorDefinition,
} from "../services/connectors";
import { authenticatedFetch, getBearerToken } from "../services/firebase";
import { useTranslation } from "../services/i18n";
import { getConnectorBrandLogo } from "./connectors/brand-logos";
import {
  type ConnectorDefinition,
  DEFAULT_CONNECTORS_CATALOG,
} from "./connectors/default-connectors";

type CategoryFilter = "all" | "dev" | "data" | "productivity";
type ConnectorIntegration = {
  connectionType?: string;
  connection_type?: string;
  displayName?: string;
  expiresAt: string | null;
  provider: string;
  serverReady: boolean;
  missingRequirements?: string[];
  status: string;
};

const INTERNAL_CONNECTOR_IDS = new Set(["exa", "fal", "pexels", "stitch"]);

function canonicalConnectorId(id: string) {
  return id === "google-drive" ? "google" : id;
}

const initialConnectors = DEFAULT_CONNECTORS_CATALOG.filter(
  (connector) => !INTERNAL_CONNECTOR_IDS.has(connector.id)
).map((connector) => ({
  ...connector,
  auth: connector.auth ?? ("oauth2" as const),
  availability: connector.availability ?? ("configured" as const),
  available: false,
  configurationRequired: connector.availability !== "planned",
  installed: false,
  status:
    connector.availability === "planned"
      ? ("planned" as const)
      : ("configuration_required" as const),
}));

export const ConnectorsPage: React.FC = () => {
  const { setIsMobileDrawerOpen } = useApp() || {};
  const { t, ti } = useTranslation();
  const categoryLabel = useCallback(
    (category: CategoryFilter) => t(`connectors.category.${category}`),
    [t]
  );
  const [connectors, setConnectors] =
    useState<ConnectorDefinition[]>(initialConnectors);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>("all");
  const [selectedConnector, setSelectedConnector] =
    useState<ConnectorDefinition | null>(null);
  const [shopDomain, setShopDomain] = useState("");
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [catalogUnavailable, setCatalogUnavailable] = useState(false);

  const syncConnectorStatus = useCallback(async () => {
    setLoadError(null);
    setCatalogUnavailable(false);
    try {
      const bearer = await getBearerToken();
      const headers: Record<string, string> = { "Cache-Control": "no-store" };
      if (bearer) {
        headers.Authorization = `Bearer ${bearer}`;
      }

      const [catalogResult, statusResult] = await Promise.allSettled([
        authenticatedFetch("/api/idealy/connectors", {
          cache: "no-store",
          credentials: "same-origin",
          headers,
        }),
        authenticatedFetch("/api/idealy/connectors/status", {
          cache: "no-store",
          credentials: "same-origin",
          headers,
        }),
      ]);
      const catalogResponse =
        catalogResult.status === "fulfilled" ? catalogResult.value : null;
      const statusResponse =
        statusResult.status === "fulfilled" ? statusResult.value : null;
      const catalogPayload = (await catalogResponse
        ?.json()
        .catch(() => null)) as {
        connectors?: PublicConnectorDefinition[];
      } | null;
      const payload = (await statusResponse?.json().catch(() => null)) as {
        error?: string;
        integrations?: ConnectorIntegration[];
      } | null;

      const remoteConnectors = Array.isArray(catalogPayload?.connectors)
        ? catalogPayload.connectors
        : [];
      const hasRemoteCatalog =
        catalogResponse?.ok && remoteConnectors.length > 0;
      const connectorsById = new Map<string, ConnectorDefinition>(
        initialConnectors.map((connector) => [connector.id, connector] as const)
      );
      if (hasRemoteCatalog) {
        for (const item of remoteConnectors) {
          const connector = toUiConnectorDefinition(item, categoryLabel);
          if (INTERNAL_CONNECTOR_IDS.has(connector.id)) continue;
          const id = canonicalConnectorId(connector.id);
          connectorsById.set(id, { ...connector, id });
        }
      }
      const catalog = [...connectorsById.values()];
      if (!catalogResponse?.ok || !hasRemoteCatalog) {
        setCatalogUnavailable(true);
      }
      if (!statusResponse?.ok || !Array.isArray(payload?.integrations)) {
        setConnectors(
          catalog.map((connector) => ({
            ...connector,
            available: false,
            configurationRequired: false,
            installed: false,
            status: "unavailable",
          }))
        );
        setLoadError(payload?.error || "Connector status unavailable.");
        return;
      }

      // The status endpoint is newest-first; keep its first record so a stale
      // duplicate can never make a valid account look disconnected.
      const byProvider = new Map<string, ConnectorIntegration>();
      for (const integration of payload.integrations) {
        if (!byProvider.has(integration.provider)) {
          byProvider.set(integration.provider, integration);
        }
      }
      setConnectors(
        catalog.map((connector) => {
          const provider =
            connector.id === "google" ? "google-drive" : connector.id;
          const remote =
            byProvider.get(provider) ?? byProvider.get(connector.id);
          if (connector.availability === "deprecated") {
            return {
              ...connector,
              available: false,
              configurationRequired: false,
              installed: false,
              status: "unavailable",
            };
          }
          if (connector.availability === "planned") {
            return {
              ...connector,
              accountLabel: undefined,
              available: false,
              configurationRequired: false,
              installed: false,
              status: "planned",
            };
          }
          if (!remote) {
            return connector;
          }

          const ready = Boolean(remote.serverReady);
          const isOAuth =
            (remote.connectionType ?? remote.connection_type) === "oauth";
          const expired =
            isOAuth &&
            (remote.status === "expired" ||
              Boolean(
                remote.expiresAt && Date.parse(remote.expiresAt) <= Date.now()
              ));
          const connected =
            ready &&
            isOAuth &&
            !expired &&
            ["active", "connected"].includes(remote.status);
          return {
            ...connector,
            accountLabel: connected ? remote.displayName : undefined,
            available: ready,
            configurationRequired: !ready,
            missingRequirements: remote.missingRequirements ?? [],
            installed: connected,
            status: connected
              ? "connected"
              : expired
                ? "expired"
                : ready && isOAuth
                  ? "not_connected"
                  : ready
                    ? "available"
                    : "configuration_required",
          };
        })
      );
    } catch (error) {
      setConnectors(
        initialConnectors.map((connector) => ({
          ...connector,
          configurationRequired: false,
          status: "unavailable",
        }))
      );
      setLoadError(error instanceof Error ? error.message : "");
    }
  }, [categoryLabel]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get("connected");
    const oauthError = params.get("error");
    const display = params.get("display");
    if (connected) {
      setFeedback({
        kind: "success",
        text: ti("connectors.returnSuccess", { name: display || connected }),
      });
    } else if (oauthError) {
      setFeedback({
        kind: "error",
        text: ti("connectors.returnError", {
          error: oauthError.replace(/_/g, " "),
        }),
      });
    }
    if (connected || oauthError) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
    void syncConnectorStatus();
  }, [syncConnectorStatus, ti]);

  const visibleConnectors = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return connectors.filter((connector) => {
      const matchesQuery =
        !query ||
        `${connector.name} ${connector.description}`
          .toLowerCase()
          .includes(query);
      const matchesCategory =
        activeCategory === "all" || connector.category === activeCategory;
      return matchesQuery && matchesCategory;
    });
  }, [activeCategory, connectors, searchQuery]);

  const handleOAuthConnect = async (
    connector: ConnectorDefinition,
    shop?: string
  ) => {
    setIsAuthenticating(true);
    setFeedback(null);
    try {
      const normalizedShop = shop
        ?.trim()
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .replace(/\/+$/, "");
      if (
        connector.id === "shopify" &&
        !normalizedShop?.match(/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/)
      ) {
        throw new Error(t("connectors.shopifyDomainInvalid"));
      }
      const bearer = await getBearerToken();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (bearer) {
        headers.Authorization = `Bearer ${bearer}`;
      }
      const returnOrigin = window.location.origin;
      const endpoint =
        connector.id === "github"
          ? "/api/idealy/connectors/github/start"
          : connector.id === "vercel"
            ? "/api/idealy/connectors/vercel/start"
            : "/api/idealy/connectors/start";
      const body =
        connector.id === "github" || connector.id === "vercel"
          ? { returnOrigin }
          : {
              provider: connector.id,
              returnOrigin,
              ...(connector.id === "shopify" ? { shop: normalizedShop } : {}),
            };

      const response = await authenticatedFetch(endpoint, {
        body: JSON.stringify(body),
        headers,
        method: "POST",
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        url?: string;
        authorizationUrl?: string;
      } | null;
      if (!response.ok) {
        throw new Error(payload?.error || t("connectors.startFailed"));
      }
      const authorizationUrl = payload?.authorizationUrl || payload?.url;
      if (!authorizationUrl) {
        throw new Error(t("connectors.startFailed"));
      }
      window.location.assign(authorizationUrl);
    } catch (error) {
      setIsAuthenticating(false);
      setFeedback({
        kind: "error",
        text:
          error instanceof Error ? error.message : t("connectors.startFailed"),
      });
    }
  };

  const handleDisconnect = async () => {
    if (!selectedConnector) {
      return;
    }
    setIsDisconnecting(true);
    try {
      const bearer = await getBearerToken();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (bearer) {
        headers.Authorization = `Bearer ${bearer}`;
      }
      const provider =
        selectedConnector.id === "google" ? "google" : selectedConnector.id;
      const response = await authenticatedFetch(
        "/api/idealy/connectors/disconnect",
        {
          body: JSON.stringify({ provider }),
          headers,
          method: "POST",
        }
      );
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!response.ok) {
        throw new Error(payload?.error || t("connectors.disconnectFailed"));
      }
      setSelectedConnector(null);
      setFeedback({
        kind: "success",
        text: ti("connectors.disconnected", { name: selectedConnector.name }),
      });
      await syncConnectorStatus();
    } catch (error) {
      setFeedback({
        kind: "error",
        text:
          error instanceof Error
            ? error.message
            : t("connectors.disconnectFailed"),
      });
    } finally {
      setIsDisconnecting(false);
    }
  };

  const statusLabel = (connector: ConnectorDefinition) =>
    connector.status === "connected"
      ? t("connectors.connected")
      : connector.status === "expired"
        ? t("connectors.expired")
        : connector.status === "not_connected"
          ? t("connectors.notConnected")
          : connector.status === "planned"
            ? t("connectors.planned")
            : connector.status === "configuration_required"
              ? connector.missingRequirements?.length
                ? t("connectors.serverSetupUnavailable")
                : t("connectors.configurationRequired")
              : connector.status === "unavailable"
                ? t("connectors.statusUnavailable")
                : t("connectors.available");

  return (
    <div className="relative flex h-full w-full flex-col overflow-y-auto bg-bg-base text-text-main selection:bg-brand-primary/20">
      <button
        aria-label={t("connectors.openNavigation")}
        className="fixed left-3 top-3 z-30 grid h-9 w-9 place-items-center rounded-xl border border-[var(--dsw-alias-border-l2)] bg-[var(--dsw-alias-bg-layer-2)] text-text-muted shadow-sm hover:text-text-main md:hidden focus-ring"
        onClick={() => setIsMobileDrawerOpen?.(true)}
        type="button"
      >
        <Menu aria-hidden="true" className="h-4 w-4" />
      </button>

      <main className="mx-auto w-full max-w-5xl px-4 py-8 md:px-8">
        <div className="mb-6">
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-text-main">
            {t("connectors.title")}
          </h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-text-muted">
            {t("connectors.subtitle")}
          </p>
        </div>

        {feedback && (
          <div
            className={`mb-5 flex items-start gap-2 rounded-xl border px-3.5 py-3 text-sm ${feedback.kind === "success" ? "border-emerald-500/20 bg-emerald-500/[0.06] text-emerald-400" : "border-rose-500/20 bg-rose-500/[0.06] text-rose-400"}`}
            role="status"
          >
            {feedback.kind === "success" ? (
              <Check aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle
                aria-hidden="true"
                className="mt-0.5 h-4 w-4 shrink-0"
              />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="mb-6 flex flex-col gap-3">
          <label className="flex h-11 items-center rounded-xl border border-border-subtle bg-bg-surface px-3.5 transition-colors focus-within:border-brand-primary/60">
            <Search
              aria-hidden="true"
              className="mr-2.5 h-4 w-4 shrink-0 text-text-muted"
            />
            <span className="sr-only">{t("connectors.searchLabel")}</span>
            <input
              className="min-w-0 flex-1 bg-transparent text-sm text-text-main outline-none placeholder:text-text-muted"
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder={t("connectors.searchPlaceholder")}
              value={searchQuery}
            />
            {searchQuery && (
              <button
                aria-label={t("connectors.clearSearch")}
                className="grid h-8 w-8 place-items-center rounded-lg text-text-muted hover:bg-bg-subtle hover:text-text-main"
                onClick={() => setSearchQuery("")}
                type="button"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </label>
          <div
            aria-label={t("connectors.category.all")}
            className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none"
            role="tablist"
          >
            {(["all", "dev", "data", "productivity"] as CategoryFilter[]).map(
              (category) => (
                <button
                  aria-selected={activeCategory === category}
                  className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-medium transition-colors focus-ring ${activeCategory === category ? "bg-text-main text-bg-base" : "text-text-muted hover:bg-bg-subtle hover:text-text-main"}`}
                  key={category}
                  onClick={() => setActiveCategory(category)}
                  role="tab"
                  type="button"
                >
                  {categoryLabel(category)}
                </button>
              )
            )}
          </div>
        </div>

        {(loadError || catalogUnavailable) && (
          <div
            className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-3.5 py-3 text-xs text-amber-200"
            role="status"
          >
            <span>
              {loadError ? t("connectors.accountStatusUnknown") : null}
              {loadError && catalogUnavailable ? " " : null}
              {catalogUnavailable ? t("connectors.catalogUnavailable") : null}
            </span>
            <button
              className="shrink-0 rounded-lg bg-bg-subtle px-3 py-1.5 font-medium text-text-main hover:bg-bg-subtle/70"
              onClick={() => void syncConnectorStatus()}
              type="button"
            >
              {t("common.retry")}
            </button>
          </div>
        )}

        {visibleConnectors.length === 0 ? (
          <div className="rounded-2xl border border-border-subtle bg-bg-surface px-5 py-10 text-center">
            <Plug
              aria-hidden="true"
              className="mx-auto h-5 w-5 text-text-muted"
            />
            <p className="mt-3 text-sm font-medium text-text-main">
              {t("connectors.emptyTitle")}
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-text-muted">
              {t("connectors.emptyDescription")}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleConnectors.map((connector) => {
              const connected = connector.status === "connected";
              return (
                <button
                  aria-label={`${connector.name} · ${statusLabel(connector)}`}
                  className="group flex min-h-28 flex-col rounded-2xl border border-border-subtle bg-bg-surface p-4 text-left transition-colors hover:border-brand-primary/40 hover:bg-bg-subtle/35 focus-ring"
                  key={connector.id}
                  onClick={() => setSelectedConnector(connector)}
                  type="button"
                >
                  <div className="flex w-full items-center gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-bg-subtle p-2">
                      {getConnectorBrandLogo(connector.id, "h-6 w-6", 24)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-text-main">
                        {connector.name}
                      </span>
                      <span
                        className={`mt-1 inline-flex items-center gap-1.5 text-[11px] ${connected ? "text-emerald-400" : connector.status === "available" ? "text-brand-primary" : connector.status === "expired" ? "text-amber-400" : "text-text-muted"}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-emerald-400" : connector.status === "available" ? "bg-brand-primary" : connector.status === "expired" ? "bg-amber-400" : "bg-text-muted/60"}`}
                        />
                        {statusLabel(connector)}
                      </span>
                    </span>
                    <span className="text-xs text-text-muted opacity-0 transition-opacity group-hover:opacity-100">
                      ›
                    </span>
                  </div>
                  <span className="mt-3 line-clamp-2 text-xs leading-5 text-text-muted">
                    {t(
                      `connectors.description.${connector.id}`,
                      connector.description
                    )}
                  </span>
                  {connector.accountLabel && (
                    <span className="mt-2 truncate text-[11px] text-text-muted/75">
                      {connector.accountLabel}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </main>

      {selectedConnector && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
          onClick={() => setSelectedConnector(null)}
        >
          <section
            aria-labelledby="connector-dialog-title"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl border border-border-subtle bg-bg-surface p-5 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
            role="dialog"
          >
            <header className="flex items-start justify-between gap-4 border-b border-border-subtle pb-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-bg-subtle p-2.5">
                  {getConnectorBrandLogo(selectedConnector.id, "h-6 w-6", 24)}
                </span>
                <div className="min-w-0">
                  <h2
                    className="truncate text-base font-semibold text-text-main"
                    id="connector-dialog-title"
                  >
                    {selectedConnector.name}
                  </h2>
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-text-muted">
                    {selectedConnector.status === "connected" ? (
                      <>
                        <ShieldCheck
                          aria-hidden="true"
                          className="h-3.5 w-3.5 text-emerald-400"
                        />
                        {t("connectors.connected")}
                      </>
                    ) : (
                      statusLabel(selectedConnector)
                    )}
                  </p>
                </div>
              </div>
              <button
                aria-label={t("common.close")}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-text-muted hover:bg-bg-subtle hover:text-text-main"
                onClick={() => setSelectedConnector(null)}
                type="button"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="space-y-4 py-4">
              <p className="text-sm leading-6 text-text-muted">
                {t(
                  `connectors.description.${selectedConnector.id}`,
                  selectedConnector.description
                )}
              </p>
              {selectedConnector.missingRequirements?.length ? (
                <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.05] px-3.5 py-3 text-xs leading-5 text-text-muted">
                  <p className="mb-1 font-medium text-text-main">
                    {t("connectors.configurationRequired")}
                  </p>
                  <p>{t("connectors.serverSetupUnavailable")}</p>
                </div>
              ) : null}
              {selectedConnector.accountLabel &&
                selectedConnector.status === "connected" && (
                  <div className="rounded-xl border border-border-subtle bg-bg-subtle/40 px-3.5 py-3 text-xs text-text-muted">
                    <span className="font-medium text-text-main">
                      {t("connectors.accountLabel")}
                    </span>
                    <span className="ml-2">
                      {selectedConnector.accountLabel}
                    </span>
                  </div>
                )}
              {selectedConnector.id === "shopify" &&
                selectedConnector.status !== "connected" && (
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-text-main">
                      {t("connectors.shopifyDomainLabel")}
                    </span>
                    <input
                      autoComplete="url"
                      className="h-10 w-full rounded-xl border border-border-subtle bg-bg-subtle px-3 text-sm text-text-main outline-none placeholder:text-text-muted focus:border-brand-primary/60"
                      inputMode="url"
                      onChange={(event) => setShopDomain(event.target.value)}
                      placeholder={t("connectors.shopifyDomainPlaceholder")}
                      spellCheck={false}
                      type="text"
                      value={shopDomain}
                    />
                  </label>
                )}
              {selectedConnector.status === "connected" ? (
                <button
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/20 px-4 py-2.5 text-sm font-medium text-rose-400 transition-colors hover:bg-rose-500/[0.06] disabled:opacity-50"
                  disabled={isDisconnecting}
                  onClick={() => void handleDisconnect()}
                  type="button"
                >
                  {isDisconnecting && (
                    <LoaderCircle
                      aria-hidden="true"
                      className="h-4 w-4 animate-spin"
                    />
                  )}
                  {t("connectors.disconnect")}
                </button>
              ) : selectedConnector.auth === "oauth2" &&
                selectedConnector.available ? (
                <button
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-primary px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-55"
                  disabled={isAuthenticating || !selectedConnector.available}
                  onClick={() =>
                    void handleOAuthConnect(
                      selectedConnector,
                      selectedConnector.id === "shopify"
                        ? shopDomain
                        : undefined
                    )
                  }
                  type="button"
                >
                  {isAuthenticating ? (
                    <LoaderCircle
                      aria-hidden="true"
                      className="h-4 w-4 animate-spin"
                    />
                  ) : (
                    getConnectorBrandLogo(selectedConnector.id, "h-4 w-4", 16)
                  )}
                  {isAuthenticating
                    ? t("connectors.redirecting")
                    : ti("connectors.connectWith", {
                        name: selectedConnector.name,
                      })}
                </button>
              ) : (
                <p className="rounded-xl border border-border-subtle bg-bg-subtle/40 px-3.5 py-3 text-center text-xs leading-5 text-text-muted">
                  {selectedConnector.status === "planned"
                    ? t("connectors.plannedDescription")
                    : selectedConnector.status === "unavailable"
                      ? t("connectors.accountStatusUnknown")
                      : selectedConnector.auth === "oauth2"
                        ? t("connectors.serverConfigurationRequired")
                        : t("connectors.serverManagedDescription")}
                </p>
              )}
              <p className="text-center text-[11px] leading-5 text-text-muted">
                {t("connectors.oauthNote")}
              </p>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
