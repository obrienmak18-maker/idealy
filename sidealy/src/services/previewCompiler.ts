import type { MissionWorkspaceFile } from "../types";

export type PreviewCompilationStatus =
  | "empty"
  | "building"
  | "ready"
  | "unsupported"
  | "error";

export type PreviewCompilationResult = {
  html: string;
  status: PreviewCompilationStatus;
  availableRoutes: Array<{ label: string; path: string }>;
};

/**
 * Extract routes from common React router layouts. This is navigation
 * metadata only; it does not claim those routes render without a project
 * development server.
 */
function routePathFromFile(filePath: string): string | null {
  const path = filePath.replace(/^\/+/, "").replaceAll("\\", "/");

  const appMatch = path.match(/^(?:src\/)?app\/(?:(.+)\/)?page\.(?:tsx|jsx|js|ts)$/);
  if (appMatch) {
    const segments = (appMatch[1] ?? "")
      .split("/")
      .filter(Boolean)
      .filter((segment) => !(segment.startsWith("(") && segment.endsWith(")")) && !segment.startsWith("@"));
    return ("/" + segments.join("/")).replace(/\/+/g, "/");
  }

  const pagesMatch = path.match(/^(?:src\/)?pages\/(.+)\.(?:tsx|jsx|js|ts)$/);
  if (!pagesMatch) return null;

  let pagePath = pagesMatch[1];
  if (pagePath.startsWith("api/") || ["_app", "_document", "_error"].includes(pagePath) || pagePath.startsWith("_middleware")) {
    return null;
  }
  if (pagePath === "index") pagePath = "";
  else if (pagePath.endsWith("/index")) pagePath = pagePath.slice(0, -6);
  return ("/" + pagePath).replace(/\/+/g, "/");
}

function htmlRoutePath(filePath: string): string | null {
  const path = filePath.replace(/^\/+/, "").replaceAll("\\", "/");
  const match = path.match(/^(?:public\/)?(.+)\.html$/i);
  if (!match) return null;
  return match[1] === "index" ? "/" : "/" + match[1];
}

export function extractAvailableRoutes(
  files: readonly MissionWorkspaceFile[]
): Array<{ label: string; path: string }> {
  const routes = new Map<string, string>();

  for (const file of files) {
    const routePath = routePathFromFile(file.path) ?? htmlRoutePath(file.path);
    if (routePath === null || routes.has(routePath)) continue;
    const label = routePath === "/"
      ? "Home"
      : routePath.slice(1).split("/")
          .map((segment) => segment.replace(/^\[|\]$/g, "").replace(/[-_]/g, " "))
          .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
          .join(" / ");
    routes.set(routePath, label);
  }

  return routes.size
    ? Array.from(routes, ([path, label]) => ({ label, path }))
    : [{ label: "Home", path: "/" }];
}

function isCompleteHtml(source: string): boolean {
  return /<!doctype\s+html|<html\b/i.test(source);
}

function hasBundlerEntry(source: string): boolean {
  return /<script\b(?=[^>]*\btype=["']module["'])(?=[^>]*\bsrc=["'][^"']+\.(?:[cm]?[jt]sx?)(?:[?#][^"']*)?["'])[^>]*>/i.test(source);
}

function hasProjectRelativeAssets(source: string): boolean {
  const resourceAttributes = /<(?:script|img|source|video|audio|link)\b[^>]*?\b(?:src|href)=["']([^"']+)["']/gi;
  for (const match of source.matchAll(resourceAttributes)) {
    const value = match[1].trim();
    if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(value)) continue;
    return true;
  }
  return false;
}

export function compileWorkspacePreview({
  files,
  singleCodeContent,
  activePath = "/",
  isStreaming = false,
}: {
  files: readonly MissionWorkspaceFile[];
  singleCodeContent?: string;
  activePath?: string;
  isStreaming?: boolean;
}): PreviewCompilationResult {
  const availableRoutes = extractAvailableRoutes(files);

  // Streaming is reported by the parent UI. No synthetic HTML, build stages,
  // or progress percentages are generated here.
  if (isStreaming) return { availableRoutes, html: "", status: "building" };

  if ((!files || files.length === 0) && !singleCodeContent?.trim()) {
    return { availableRoutes: [{ label: "Home", path: "/" }], html: "", status: "empty" };
  }

  let targetFile: MissionWorkspaceFile | undefined;
  if (files.length) {
    const normalizedTarget = "/" + activePath.split("/").filter(Boolean).join("/");
    const candidates = files
      .filter((file) => (routePathFromFile(file.path) ?? htmlRoutePath(file.path)) === normalizedTarget)
      .sort((left, right) => (right.version ?? 0) - (left.version ?? 0));
    targetFile = candidates[0];

    if (!targetFile && normalizedTarget !== "/") {
      targetFile = files
        .filter((file) => (routePathFromFile(file.path) ?? htmlRoutePath(file.path)) === "/")
        .sort((left, right) => (right.version ?? 0) - (left.version ?? 0))[0];
    }
    targetFile ??= files.find((file) => /\.html$/i.test(file.path));
  }

  const source = targetFile?.content || singleCodeContent || "";
  if (!isCompleteHtml(source)) {
    return {
      availableRoutes,
      html: "",
      status: "unsupported",
    };
  }

  if (hasBundlerEntry(source) || hasProjectRelativeAssets(source)) {
    return {
      availableRoutes,
      html: "",
      status: "unsupported",
    };
  }

  return { availableRoutes, html: source, status: "ready" };
}
