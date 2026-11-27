import { describe, expect, it } from "vitest";
import type { MissionWorkspaceFile } from "../types";
import { compileWorkspacePreview, extractAvailableRoutes } from "../services/previewCompiler";

const file = (path: string, content: string): MissionWorkspaceFile => ({
  content,
  path,
  version: 1,
});

describe("compileWorkspacePreview", () => {
  it("reports an empty workspace without manufacturing an HTML page", () => {
    expect(compileWorkspacePreview({ files: [] })).toMatchObject({
      html: "",
      status: "empty",
    });
  });

  it("reports streaming without fake build steps or percentage progress", () => {
    const result = compileWorkspacePreview({ files: [], isStreaming: true });
    expect(result.status).toBe("building");
    expect(result.html).toBe("");
    expect(result.html).not.toMatch(/progress|building your application/i);
  });

  it("serves a self-contained HTML document as-is", () => {
    const html = "<!doctype html><html><body><h1>Standalone</h1></body></html>";
    expect(compileWorkspacePreview({ files: [file("index.html", html)] })).toMatchObject({
      html,
      status: "ready",
    });
  });

  it("selects the static HTML document matching the active route", () => {
    const home = "<!doctype html><html><body>Home</body></html>";
    const about = "<!doctype html><html><body>About</body></html>";
    expect(compileWorkspacePreview({
      activePath: "/about",
      files: [file("index.html", home), file("about.html", about)],
    })).toMatchObject({ html: about, status: "ready" });
  });

  it("does not transform framework source into a misleading preview", () => {
    const result = compileWorkspacePreview({
      files: [file("src/App.tsx", "export default function App(){ return <main>App</main> }")],
    });
    expect(result.status).toBe("unsupported");
    expect(result.html).toBe("");
  });

  it("requires the real project runtime for module entry points and local assets", () => {
    const moduleHtml = '<!doctype html><html><head></head><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>';
    const localAssetHtml = '<!doctype html><html><body><img src="./logo.svg"></body></html>';

    expect(compileWorkspacePreview({ files: [file("index.html", moduleHtml)] }).status).toBe("unsupported");
    expect(compileWorkspacePreview({ files: [file("index.html", localAssetHtml)] }).status).toBe("unsupported");
  });

  it("extracts route metadata without treating it as proof of a running preview", () => {
    expect(extractAvailableRoutes([
      file("src/app/page.tsx", ""),
      file("src/app/(main)/projects/[projectId]/page.tsx", ""),
      file("src/pages/api/health.ts", ""),
    ])).toEqual([
      { label: "Home", path: "/" },
      { label: "Projects / ProjectId", path: "/projects/[projectId]" },
    ]);
  });
});
