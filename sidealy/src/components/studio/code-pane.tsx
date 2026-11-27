import {
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  File,
  FileCode2,
  FileJson,
  FileText,
  Folder,
  FolderOpen,
  Image,
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  Save,
  Search,
  Terminal,
  X,
} from "lucide-react";
import type React from "react";
import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { MissionWorkspaceFile } from "../../types";
import type { AllowedCommand } from "../../services/runtime/types";
import { useTranslation } from "../../services/i18n";
import { StudioViewportContext } from "./studio-layout";
import { CodeEditor } from "./CodeEditor";

function stripAnsi(raw: string): string {
  return raw
    .replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, "")
    .replace(/\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/g, "")
    .replace(/[^\n]*\r(?!\n)/g, "");
}

interface CodePaneProps {
  files: MissionWorkspaceFile[];
  isStreaming?: boolean;
  missionEvents?: Array<{
    agent?: string;
    created_at?: string;
    event_type?: string;
    id?: string;
    path?: string | null;
    summary?: string;
  }>;
  onDownloadProject?: () => void;
  onExecuteCommand?: (
    command: AllowedCommand,
    options?: { onOutput?: (chunk: string) => void }
  ) => Promise<{ exitCode: number; output: string }>;
  onFileSelect?: (path: string) => void;
  onSaveFile?: (path: string, content: string) => Promise<void>;
  terminalOutput?: string;
}

/** Build a nested tree from flat file paths */
type TreeNode = {
  children: TreeNode[];
  file?: MissionWorkspaceFile;
  isDir: boolean;
  name: string;
  path: string;
};

function buildTree(files: MissionWorkspaceFile[]): TreeNode[] {
  const root: TreeNode = { children: [], isDir: true, name: "", path: "" };
  for (const file of files) {
    const parts = file.path.replace(/\\/g, "/").replace(/^\/+/, "").split("/");
    let current = root;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const isLast = i === parts.length - 1;
      const existing = current.children.find((c) => c.name === part);
      if (existing) {
        current = existing;
      } else {
        const newNode: TreeNode = {
          children: [],
          file: isLast ? file : undefined,
          isDir: !isLast,
          name: part,
          path: parts.slice(0, i + 1).join("/"),
        };
        current.children.push(newNode);
        current = newNode;
      }
    }
  }
  const sortNodes = (nodes: TreeNode[]): TreeNode[] =>
    [...nodes]
      .sort((a, b) => {
        if (a.isDir && !b.isDir) return -1;
        if (!a.isDir && b.isDir) return 1;
        return a.name.localeCompare(b.name);
      })
      .map((n) => ({ ...n, children: sortNodes(n.children) }));
  return sortNodes(root.children);
}

function fileIcon(name: string) {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (["tsx", "ts", "jsx", "js"].includes(ext)) {
    return <FileCode2 className="h-3.5 w-3.5 text-sky-400" />;
  }
  if (ext === "json") {
    return <FileJson className="h-3.5 w-3.5 text-yellow-400" />;
  }
  if (["md", "txt", "mdx"].includes(ext)) {
    return <FileText className="h-3.5 w-3.5 text-[var(--dsw-alias-label-tertiary)]" />;
  }
  if (["png", "jpg", "jpeg", "svg", "webp", "gif", "ico"].includes(ext)) {
    return <Image className="h-3.5 w-3.5 text-pink-400" />;
  }
  if (["css", "scss", "less"].includes(ext)) {
    return <FileCode2 className="h-3.5 w-3.5 text-violet-400" />;
  }
  return <File className="h-3.5 w-3.5 text-[var(--dsw-alias-label-tertiary)]" />;
}

const FileTreeItem: React.FC<{
  compact?: boolean;
  depth: number;
  node: TreeNode;
  onSelect: (p: string) => void;
  openDirs: Set<string>;
  selectedPath: string;
  toggleDir: (p: string) => void;
}> = ({ node, depth, selectedPath, openDirs, toggleDir, onSelect, compact = false }) => {
  const isOpen = openDirs.has(node.path);
  const isSelected = selectedPath === node.path;

  if (node.isDir) {
    return (
      <>
        <button
          className={`flex w-full items-center gap-1 text-left text-[11px] font-medium text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] rounded-md transition-colors ${compact ? "min-h-11 py-2" : "py-1"}`}
          onClick={() => toggleDir(node.path)}
          style={{ paddingLeft: `${8 + depth * 12}px` }}
          type="button"
        >
          {isOpen ? (
            <ChevronDown className="h-3 w-3 shrink-0" />
          ) : (
            <ChevronRight className="h-3 w-3 shrink-0" />
          )}
          {isOpen ? (
            <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[var(--idealy-teal-petrol)]" />
          ) : (
            <Folder className="h-3.5 w-3.5 shrink-0 text-[var(--idealy-teal-petrol)]" />
          )}
          <span className="truncate">{node.name}</span>
        </button>
        {isOpen &&
          node.children.map((child) => (
            <FileTreeItem
              depth={depth + 1}
              compact={compact}
              key={child.path}
              node={child}
              onSelect={onSelect}
              openDirs={openDirs}
              selectedPath={selectedPath}
              toggleDir={toggleDir}
            />
          ))}
      </>
    );
  }

  return (
    <button
      className={`flex w-full items-center gap-1.5 text-left text-[11px] rounded-md transition-colors ${compact ? "min-h-11 py-2" : "py-1"} ${
        isSelected
          ? "bg-[var(--idealy-teal-bg)]/30 text-[var(--dsw-alias-label-primary)] font-semibold"
          : "text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)]"
      }`}
      onClick={() => onSelect(node.path)}
      style={{ paddingLeft: `${20 + depth * 12}px` }}
      type="button"
    >
      {fileIcon(node.name)}
      <span className="truncate">{node.name}</span>
    </button>
  );
};

export const CodePane: React.FC<CodePaneProps> = ({
  files,
  onFileSelect,
  onSaveFile,
  terminalOutput = "",
  onDownloadProject,
  onExecuteCommand,
  missionEvents = [],
  isStreaming = false,
}) => {
  const { t } = useTranslation();
  const compactWorkspace = useContext(StudioViewportContext) === "compact";
  const [selectedPath, setSelectedPath] = useState<string>(() => {
    const main =
      files.find((f) => f.path === "src/App.tsx") ??
      files.find((f) => f.path.endsWith("index.html")) ??
      files[0];
    return main?.path ?? "";
  });

  const [openDirs, setOpenDirs] = useState<Set<string>>(() => {
    const dirs = new Set<string>();
    for (const f of files) {
      const parts = f.path.replace(/\\/g, "/").replace(/^\/+/, "").split("/");
      if (parts.length > 1) dirs.add(parts[0]);
      if (parts.length > 2) dirs.add(`${parts[0]}/${parts[1]}`);
    }
    return dirs;
  });

  const [sidebarTab, setSidebarTab] = useState<"files" | "search">("files");
  const [searchQuery, setSearchQuery] = useState("");
  const [explorerCollapsed, setExplorerCollapsed] = useState(false);
  const [bottomPanelOpen, setBottomPanelOpen] = useState(false);
  const [bottomPanelExpanded, setBottomPanelExpanded] = useState(false);
  const [bottomTab, setBottomTab] = useState<"idealy" | "terminal" | "build">("idealy");
  const [openTabs, setOpenTabs] = useState<string[]>(() =>
    selectedPath ? [selectedPath] : []
  );

  // Editor Draft and Unsaved State
  const [editorDraft, setEditorDraft] = useState("");
  const [dirtyFiles, setDirtyFiles] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccessNotice, setSaveSuccessNotice] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [terminalCommand, setTerminalCommand] = useState("");
  const [commandRunning, setCommandRunning] = useState(false);
  const [commandStatus, setCommandStatus] = useState<string | null>(null);
  const [buildOutput, setBuildOutput] = useState("");
  const [buildStatus, setBuildStatus] = useState<string | null>(null);
  const [mobileFilePickerOpen, setMobileFilePickerOpen] = useState(false);

  const tree = useMemo(() => buildTree(files), [files]);

  useEffect(() => {
    if (!mobileFilePickerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileFilePickerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileFilePickerOpen]);

  const selectedFile = useMemo(
    () => files.find((f) => f.path === selectedPath),
    [files, selectedPath]
  );

  // Sync draft when selected file changes
  useEffect(() => {
    if (dirtyFiles[selectedPath] !== undefined) {
      setEditorDraft(dirtyFiles[selectedPath]);
    } else {
      setEditorDraft(selectedFile?.content ?? "");
    }
  }, [selectedPath, selectedFile?.content, dirtyFiles]);

  const isCurrentDirty = selectedFile
    ? editorDraft !== selectedFile.content
    : false;

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase();
    return files
      .filter(
        (f) =>
          f.path.toLowerCase().includes(q) ||
          f.content.toLowerCase().includes(q)
      )
      .slice(0, 30);
  }, [files, searchQuery]);

  const toggleDir = useCallback((p: string) => {
    setOpenDirs((prev) => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      return next;
    });
  }, []);

  const selectFile = useCallback(
    (path: string) => {
      setSelectedPath(path);
      onFileSelect?.(path);
      setOpenTabs((tabs) => (tabs.includes(path) ? tabs : [...tabs, path]));
      setMobileFilePickerOpen(false);
    },
    [onFileSelect]
  );

  const closeTab = useCallback(
    (path: string) => {
      setOpenTabs((tabs) => {
        const next = tabs.filter((t) => t !== path);
        if (selectedPath === path && next.length > 0) {
          setSelectedPath(next.at(-1) ?? "");
        }
        return next;
      });
    },
    [selectedPath]
  );

  const handleEditorChange = (val: string) => {
    setEditorDraft(val);
    setDirtyFiles((prev) => ({ ...prev, [selectedPath]: val }));
  };

  const handleSave = useCallback(async () => {
    if (!selectedPath || !onSaveFile || isSaving) return;
    setIsSaving(true);
    setSaveError("");
    const contentBeingSaved = editorDraft;
    try {
      await onSaveFile(selectedPath, contentBeingSaved);
      setDirtyFiles((prev) => {
        // Keep newer edits made while this request was in flight.
        if (prev[selectedPath] !== contentBeingSaved) return prev;
        const next = { ...prev };
        delete next[selectedPath];
        return next;
      });
      setSaveSuccessNotice(true);
      setTimeout(() => setSaveSuccessNotice(false), 2000);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Save failed.");
    } finally {
      setIsSaving(false);
    }
  }, [selectedPath, onSaveFile, isSaving, editorDraft]);

  const fileName = (path: string) => path.split("/").pop() ?? path;

  const executeTerminalCommand = async () => {
    const input = terminalCommand.trim();
    if (!input || !onExecuteCommand || commandRunning) return;

    let command: AllowedCommand | null = null;
    if (input === "npm ci") command = { kind: "npm-ci" };
    else if (input === "npm install") command = { kind: "npm-install" };
    else if (input === "npm run build") command = { kind: "npm-run", script: "build" };
    else if (input === "npm run preview") command = { kind: "npm-run", script: "preview" };
    else if (input === "npm run start") command = { kind: "npm-run", script: "start" };
    else if (input === "npx tsc --noEmit") command = { kind: "tsc-noemit" };
    else if (input.startsWith("npm install ")) {
      const packages = input.slice("npm install ".length).split(/\s+/).filter(Boolean);
      if (packages.length > 0) command = { kind: "npm-install", packages };
    }
    if (!command) {
      const managerMatch = input.match(/^(npm|pnpm|yarn)\s+(.*)$/);
      const manager = managerMatch?.[1] as "npm" | "pnpm" | "yarn" | undefined;
      const args = managerMatch?.[2]?.trim();
      const runMatch = args?.match(/^(?:run\s+)?(build|preview|start|dev)$/);
      if (manager && args === "install") {
        command = { kind: "package-install", manager, locked: false, yarnClassic: manager === "yarn" };
      } else if (manager === "npm" && args === "ci") {
        command = { kind: "package-install", manager, locked: true };
      } else if (manager && runMatch) {
        command = {
          kind: "package-run",
          manager,
          script: runMatch[1] as "dev" | "build" | "start" | "preview",
          yarnClassic: manager === "yarn",
        };
      }
    }

    if (!command) {
      setCommandStatus("Command not allowed. Use npm, pnpm, or Yarn Classic install/run commands from the allowed list, or npx tsc --noEmit.");
      return;
    }

    const isBuild = command.kind === "npm-run" && command.script === "build";
    if (isBuild) {
      setBuildOutput("");
      setBuildStatus("Build running…");
    }
    setCommandRunning(true);
    setCommandStatus("Running…");
    try {
      const result = await onExecuteCommand(
        command,
        isBuild
          ? { onOutput: (chunk) => setBuildOutput((current) => `${current}${chunk}`.slice(-18_000)) }
          : undefined
      );
      setCommandStatus(result.exitCode === 0 ? "Exited with code 0" : `Exited with code ${result.exitCode}`);
      if (isBuild) {
        setBuildOutput(result.output);
        setBuildStatus(result.exitCode === 0 ? "Build completed" : `Build failed (exit ${result.exitCode})`);
      }
      setTerminalCommand("");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Command failed.";
      setCommandStatus(message);
      if (isBuild) {
        setBuildOutput(message);
        setBuildStatus("Build failed");
      }
    } finally {
      setCommandRunning(false);
    }
  };

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[var(--dsw-alias-bg-base)]">
      <div className="flex flex-1 overflow-hidden">
        {/* Left File Explorer */}
        <div className={`${compactWorkspace ? "hidden" : `flex shrink-0 flex-col overflow-hidden bg-[var(--dsw-alias-bg-base)] transition-[width] duration-150 ${explorerCollapsed ? "w-0 border-0" : "w-48 border-r border-[var(--dsw-alias-border-l1)]"}`}`}>
          {/* Explorer Header / Mode Tabs */}
          <div className="flex items-center border-b border-[var(--dsw-alias-border-l1)] px-2 py-1.5">
            <button
              aria-label={explorerCollapsed ? "Afficher l’explorateur de fichiers" : "Masquer l’explorateur de fichiers"}
              className="mr-1 grid h-7 w-7 shrink-0 place-items-center rounded-md text-[var(--dsw-alias-label-tertiary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--idealy-teal-petrol)]"
              onClick={() => setExplorerCollapsed((collapsed) => !collapsed)}
              title={explorerCollapsed ? "Afficher les fichiers" : "Masquer les fichiers"}
              type="button"
            >
              {explorerCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
            <button
              className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                sidebarTab === "files"
                  ? "text-[var(--dsw-alias-label-primary)] bg-[var(--dsw-alias-interactive-bg-hover)]"
                  : "text-[var(--dsw-alias-label-tertiary)] hover:text-[var(--dsw-alias-label-secondary)]"
              }`}
              onClick={() => setSidebarTab("files")}
              type="button"
            >
              Files
            </button>
            <button
              className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                sidebarTab === "search"
                  ? "text-[var(--dsw-alias-label-primary)] bg-[var(--dsw-alias-interactive-bg-hover)]"
                  : "text-[var(--dsw-alias-label-tertiary)] hover:text-[var(--dsw-alias-label-secondary)]"
              }`}
              onClick={() => setSidebarTab("search")}
              type="button"
            >
              Search
            </button>
            <div className="flex-1" />
            {onDownloadProject && (
              <button
                aria-label="Télécharger le projet"
                className="grid h-6 w-6 place-items-center rounded-md text-[var(--dsw-alias-label-tertiary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)] transition-colors"
                onClick={onDownloadProject}
                title="Télécharger le projet (ZIP)"
                type="button"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* File Tree / Search */}
          <div className="flex-1 overflow-y-auto p-1">
            {sidebarTab === "files" ? (
              tree.map((node) => (
                <FileTreeItem
                  compact={compactWorkspace}
                  depth={0}
                  key={node.path}
                  node={node}
                  onSelect={selectFile}
                  openDirs={openDirs}
                  selectedPath={selectedPath}
                  toggleDir={toggleDir}
                />
              ))
            ) : (
              <div className="space-y-2 p-1">
                <div className="relative">
                  <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--dsw-alias-label-tertiary)]" />
                  <input
                    aria-label="Chercher dans les fichiers"
                    className="w-full rounded-lg border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-2)] py-1.5 pl-7 pr-2 text-[11px] text-[var(--dsw-alias-label-primary)] placeholder:text-[var(--dsw-alias-label-caption)] focus:outline-none focus:border-[var(--idealy-teal-petrol)]"
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Chercher dans les fichiers…"
                    type="text"
                    value={searchQuery}
                  />
                </div>
                {searchResults.map((f) => (
                  <button
                    className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] text-left transition-colors"
                    key={f.path}
                    onClick={() => {
                      selectFile(f.path);
                      setSidebarTab("files");
                    }}
                    type="button"
                  >
                    {fileIcon(f.path.split("/").pop() ?? "")}
                    <span className="truncate">{f.path}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Main Editor Area */}
        <div className="flex flex-1 flex-col overflow-hidden bg-[#0d1117]">
          {/* File Tabs Bar */}
          <div className="flex h-8 items-center justify-between border-b border-white/10 bg-[#161b22] px-1 overflow-x-auto">
            {compactWorkspace && (
              <button
                aria-label="Choisir un fichier du projet"
                className="inline-flex h-7 max-w-40 shrink-0 items-center gap-1.5 rounded-md px-2 text-[11px] text-[#c9d1d9] hover:bg-white/10"
                onClick={() => setMobileFilePickerOpen(true)}
                type="button"
              >
                <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[var(--idealy-teal-petrol)]" />
                <span className="truncate">{selectedPath ? fileName(selectedPath) : "Fichiers"}</span>
                <ChevronDown className="h-3 w-3 shrink-0" />
              </button>
            )}
            <div className="flex items-center">
              {openTabs.map((path) => {
                const active = path === selectedPath;
                const isTabDirty = dirtyFiles[path] !== undefined;
                return (
                  <div
                    className={`group flex h-8 items-center gap-1.5 border-r border-white/5 px-2 sm:px-3 text-[11px] transition-colors cursor-pointer select-none ${compactWorkspace && !active ? "hidden" : ""} ${
                      active
                        ? "bg-[#0d1117] text-white font-medium border-t-2 border-t-[var(--idealy-teal-petrol)]"
                        : "text-[#8b949e] hover:text-[#c9d1d9] hover:bg-white/5"
                    }`}
                    key={path}
                    onClick={() => selectFile(path)}
                    role="tab"
                    tabIndex={0}
                  >
                    {fileIcon(fileName(path))}
                    <span className="max-w-[120px] truncate">{fileName(path)}</span>
                    {isTabDirty && (
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-400" title="Modifications non enregistrées" />
                    )}
                    <button
                      aria-label={`Fermer ${fileName(path)}`}
                      className="ml-1 grid h-4 w-4 place-items-center rounded text-[#8b949e] opacity-0 group-hover:opacity-100 hover:bg-white/10 hover:text-white transition-all"
                      onClick={(e) => {
                        e.stopPropagation();
                        closeTab(path);
                      }}
                      type="button"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Save Action */}
            <div className="flex items-center gap-1.5 pr-2">
              {saveError && (
                <span className="max-w-56 truncate text-[10px] font-medium text-rose-300" role="alert" title={saveError}>
                  {saveError}
                </span>
              )}
              {saveSuccessNotice && (
                <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400 font-medium">
                  <Check className="h-3 w-3" />
                  <span>{t("common.saved")}</span>
                </span>
              )}
              {isCurrentDirty && (
                <button
                  className="flex items-center gap-1 rounded-md bg-[var(--idealy-teal-petrol)] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90 active:scale-95 transition-all shadow-xs"
                  disabled={isSaving}
                  onClick={handleSave}
                  title={`${t("common.save")} (Ctrl+S)`}
                  type="button"
                >
                  <Save className="h-3 w-3" />
                  <span>{t("common.save")}</span>
                </button>
              )}
            </div>
          </div>

          {/* Breadcrumb Path */}
          {selectedPath && (
            <div className="flex h-6 shrink-0 items-center gap-1 border-b border-white/5 bg-[#0d1117] px-4 text-[10px] text-[#8b949e] font-mono">
              {selectedPath.split("/").map((seg, i, arr) => (
                <span className="flex items-center gap-1" key={`${seg}-${i}`}>
                  {i > 0 && <ChevronRight className="h-2.5 w-2.5 text-[#484f58]" />}
                  <span className={i === arr.length - 1 ? "text-[#c9d1d9] font-medium" : ""}>
                    {seg}
                  </span>
                </span>
              ))}
            </div>
          )}

          {/* Lazy-loaded CodeMirror editor with real language modes and line numbers */}
          <div className="flex min-h-0 flex-1 overflow-hidden bg-[#0d1117]">
            {selectedFile ? (
              <CodeEditor
                ariaLabel={`Éditeur de code pour ${selectedPath}`}
                filePath={selectedPath}
                key={selectedPath}
                onChange={handleEditorChange}
                onSave={() => { void handleSave(); }}
                value={editorDraft}
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-xs text-[#8b949e]">
                Sélectionnez un fichier pour l'éditer
              </div>
            )}
          </div>
        </div>
      </div>

      {compactWorkspace && mobileFilePickerOpen && (
        <div
          aria-label="Fichiers du projet"
          aria-modal="true"
          className="absolute inset-0 z-30 flex flex-col bg-[var(--dsw-alias-bg-base)]"
          role="dialog"
        >
          <div className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--dsw-alias-border-l1)] px-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--dsw-alias-label-primary)]">
              <FolderOpen className="h-4 w-4 text-[var(--idealy-teal-petrol)]" />
              Fichiers du projet
            </div>
            <button
              aria-label="Fermer les fichiers"
              className="grid h-9 w-9 place-items-center rounded-lg text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)]"
              onClick={() => setMobileFilePickerOpen(false)}
              type="button"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex shrink-0 items-center gap-2 border-b border-[var(--dsw-alias-border-l1)] p-2">
            <button
              aria-pressed={sidebarTab === "files"}
              className={`rounded-lg px-3 py-2 text-xs font-medium ${sidebarTab === "files" ? "bg-[var(--dsw-alias-bg-layer-2)] text-[var(--dsw-alias-label-primary)]" : "text-[var(--dsw-alias-label-secondary)]"}`}
              onClick={() => setSidebarTab("files")}
              type="button"
            >
              Fichiers
            </button>
            <button
              aria-pressed={sidebarTab === "search"}
              className={`rounded-lg px-3 py-2 text-xs font-medium ${sidebarTab === "search" ? "bg-[var(--dsw-alias-bg-layer-2)] text-[var(--dsw-alias-label-primary)]" : "text-[var(--dsw-alias-label-secondary)]"}`}
              onClick={() => setSidebarTab("search")}
              type="button"
            >
              Recherche
            </button>
            {onDownloadProject && (
              <button
                className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)]"
                onClick={onDownloadProject}
                type="button"
              >
                <Download className="h-3.5 w-3.5" />
                ZIP
              </button>
            )}
          </div>
          <div className="flex-1 overflow-y-auto p-2">
            {sidebarTab === "files" ? (
              tree.map((node) => (
                <FileTreeItem
                  compact={compactWorkspace}
                  depth={0}
                  key={node.path}
                  node={node}
                  onSelect={selectFile}
                  openDirs={openDirs}
                  selectedPath={selectedPath}
                  toggleDir={toggleDir}
                />
              ))
            ) : (
              <div className="space-y-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--dsw-alias-label-tertiary)]" />
                  <input
                    aria-label="Chercher dans les fichiers"
                    autoFocus
                    className="h-11 w-full rounded-xl border border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-layer-2)] py-2 pl-10 pr-3 text-sm text-[var(--dsw-alias-label-primary)] placeholder:text-[var(--dsw-alias-label-caption)] focus:outline-none focus:border-[var(--idealy-teal-petrol)]"
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="Chercher dans les fichiers…"
                    type="search"
                    value={searchQuery}
                  />
                </div>
                {searchResults.map((file) => (
                  <button
                    className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-[var(--dsw-alias-label-secondary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)]"
                    key={file.path}
                    onClick={() => {
                      selectFile(file.path);
                      setSidebarTab("files");
                    }}
                    type="button"
                  >
                    {fileIcon(file.path.split("/").pop() ?? "")}
                    <span className="truncate">{file.path}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Collapsible Bottom Developer Panel (Bolt Inspiration) */}
      <div className="shrink-0 border-t border-[var(--dsw-alias-border-l1)] bg-[var(--dsw-alias-bg-base)]">
        {/* Dock Tab Bar */}
        <div className="flex h-7 items-center gap-1 px-3 bg-[var(--dsw-alias-bg-base)]">
          <button
            className={`flex items-center gap-1 rounded-md px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
              bottomPanelOpen && bottomTab === "idealy"
                ? "bg-[var(--dsw-alias-bg-layer-2)] text-[var(--dsw-alias-label-primary)] shadow-2xs"
                : "text-[var(--dsw-alias-label-tertiary)] hover:text-[var(--dsw-alias-label-secondary)]"
            }`}
            onClick={() => {
              setBottomPanelOpen(true);
              setBottomTab("idealy");
            }}
            type="button"
          >
            <Layers className="h-3 w-3 text-[var(--idealy-teal-petrol)]" />
            <span>Idealy</span>
          </button>

          <button
            className={`flex items-center gap-1 rounded-md px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
              bottomPanelOpen && bottomTab === "terminal"
                ? "bg-[var(--dsw-alias-bg-layer-2)] text-[var(--dsw-alias-label-primary)] shadow-2xs"
                : "text-[var(--dsw-alias-label-tertiary)] hover:text-[var(--dsw-alias-label-secondary)]"
            }`}
            onClick={() => {
              setBottomPanelOpen(true);
              setBottomTab("terminal");
            }}
            type="button"
          >
            <Terminal className="h-3 w-3" />
            <span>Terminal</span>
          </button>

          <button
            className={`flex items-center gap-1 rounded-md px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
              bottomPanelOpen && bottomTab === "build"
                ? "bg-[var(--dsw-alias-bg-layer-2)] text-[var(--dsw-alias-label-primary)] shadow-2xs"
                : "text-[var(--dsw-alias-label-tertiary)] hover:text-[var(--dsw-alias-label-secondary)]"
            }`}
            onClick={() => {
              setBottomPanelOpen(true);
              setBottomTab("build");
            }}
            type="button"
          >
            <span>Build log</span>
          </button>

          <div className="flex-1" />

          {bottomPanelOpen && (
            <button
              aria-label={bottomPanelExpanded ? "Compact developer dock" : "Expand developer dock"}
              className="rounded px-1.5 py-0.5 text-[10px] font-medium text-[var(--dsw-alias-label-tertiary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] hover:text-[var(--dsw-alias-label-primary)] transition-colors"
              onClick={() => setBottomPanelExpanded((expanded) => !expanded)}
              type="button"
            >
              {bottomPanelExpanded ? "Compact" : "Tall"}
            </button>
          )}

          {bottomPanelOpen ? (
            <button
              aria-label="Collapse developer dock"
              className="grid h-5 w-5 place-items-center rounded text-[var(--dsw-alias-label-tertiary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] transition-colors"
              onClick={() => setBottomPanelOpen(false)}
              type="button"
            >
              <ChevronDown className="h-3 w-3" />
            </button>
          ) : (
            <button
              aria-label="Expand developer dock"
              className="grid h-5 w-5 place-items-center rounded text-[var(--dsw-alias-label-tertiary)] hover:bg-[var(--dsw-alias-interactive-bg-hover)] transition-colors"
              onClick={() => setBottomPanelOpen(true)}
              type="button"
            >
              <ChevronRight className="h-3 w-3 -rotate-90" />
            </button>
          )}
        </div>

        {/* Dock Content */}
        {bottomPanelOpen && (
          <div className={`${bottomPanelExpanded ? "h-64" : "h-40"} overflow-auto bg-[#0d1117] p-3 text-[11px] font-mono leading-relaxed text-[#8b949e] border-t border-white/5 transition-[height] duration-150`}>
            {bottomTab === "terminal" ? (
              <div className="flex h-full min-h-0 flex-col gap-2">
                <pre aria-live="polite" className="min-h-0 flex-1 whitespace-pre-wrap overflow-auto">
                  {terminalOutput ? stripAnsi(terminalOutput) : "No terminal output yet."}
                  {commandStatus ? `\n${commandStatus}` : ""}
                </pre>
                <form
                  className="flex shrink-0 items-center gap-2 border-t border-white/10 pt-2"
                  onSubmit={(event) => { event.preventDefault(); void executeTerminalCommand(); }}
                >
                  <span aria-hidden="true" className="text-emerald-400">$</span>
                  <input
                    aria-label="Terminal command"
                    autoCapitalize="none"
                    autoComplete="off"
                    className="min-w-0 flex-1 bg-transparent text-xs text-[#e6edf3] outline-none placeholder:text-[#6e7681]"
                    disabled={commandRunning || !onExecuteCommand}
                    onChange={(event) => setTerminalCommand(event.target.value)}
                    placeholder={onExecuteCommand ? "Run an allowed npm command…" : "Start the preview runtime to use commands."}
                    spellCheck={false}
                    value={terminalCommand}
                  />
                  <button
                    aria-label="Run command"
                    className="grid h-8 w-8 place-items-center rounded-md bg-[var(--idealy-teal-petrol)] text-white disabled:cursor-not-allowed disabled:opacity-40"
                    disabled={commandRunning || !onExecuteCommand || !terminalCommand.trim()}
                    type="submit"
                  >
                    <Play className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>
            ) : bottomTab === "idealy" ? (
              <div className="space-y-1.5">
                <div className="text-white/80 font-semibold mb-2">
                  Idealy mission events:
                </div>
                {missionEvents.length > 0 ? (
                  missionEvents.map((evt, idx) => (
                    <div className="flex items-center gap-2 text-[10px]" key={evt.id || idx}>
                      <span className="text-[#484f58]">
                        {evt.created_at ? new Date(evt.created_at).toLocaleTimeString() : "--:--:--"}
                      </span>
                      <span className="text-emerald-400 font-semibold">[{evt.event_type}]</span>
                      <span className="text-white/70">{evt.agent ? `${evt.agent}: ` : ""}{evt.path || evt.summary || "Mission updated"}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-[#484f58]">
                    {isStreaming ? "Generation in progress; waiting for mission events…" : "No mission events are available for this conversation yet."}
                  </p>
                )}
              </div>
            ) : (
              <div className="flex h-full min-h-0 flex-col gap-2 text-xs">
                <div className="flex shrink-0 items-center justify-between gap-2">
                  <span className="text-white/80 font-semibold">Build log</span>
                  {buildStatus && <span className={buildStatus === "Build completed" ? "text-emerald-400" : buildStatus.startsWith("Build failed") ? "text-rose-400" : "text-amber-300"}>{buildStatus}</span>}
                </div>
                {buildOutput ? (
                  <pre aria-live="polite" className="min-h-0 flex-1 whitespace-pre-wrap overflow-auto text-[#8b949e]">{stripAnsi(buildOutput)}</pre>
                ) : (
                  <p className="text-[#8b949e]">Run <code>npm run build</code> in the Terminal tab to inspect real build output and exit status.</p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
