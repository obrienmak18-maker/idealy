import React, { useEffect, useRef, useState } from "react";

type CodeEditorProps = {
  ariaLabel: string;
  filePath: string;
  onChange: (value: string) => void;
  onSave: () => void;
  value: string;
};

type EditorViewInstance = import("@codemirror/view").EditorView;

async function loadLanguage(filePath: string) {
  const extension = filePath.split(".").pop()?.toLowerCase();
  if (["ts", "tsx", "js", "jsx", "mjs", "cjs"].includes(extension ?? "")) {
    const { javascript } = await import("@codemirror/lang-javascript");
    return javascript({ jsx: true, typescript: ["ts", "tsx"].includes(extension ?? "") });
  }
  if (["html", "htm", "svg", "xml"].includes(extension ?? "")) {
    const { html } = await import("@codemirror/lang-html");
    return html();
  }
  if (["css", "scss", "less"].includes(extension ?? "")) {
    const { css } = await import("@codemirror/lang-css");
    return css();
  }
  if (["json", "jsonc"].includes(extension ?? "")) {
    const { json } = await import("@codemirror/lang-json");
    return json();
  }
  if (["md", "mdx"].includes(extension ?? "")) {
    const { markdown } = await import("@codemirror/lang-markdown");
    return markdown();
  }
  if (["py", "python"].includes(extension ?? "")) {
    const { python } = await import("@codemirror/lang-python");
    return python();
  }
  return null;
}

export const CodeEditor: React.FC<CodeEditorProps> = ({ ariaLabel, filePath, onChange, onSave, value }) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorViewInstance | null>(null);
  const valueRef = useRef(value);
  const onChangeRef = useRef(onChange);
  const onSaveRef = useRef(onSave);
  const [loadError, setLoadError] = useState("");
  const [ready, setReady] = useState(false);

  valueRef.current = value;
  onChangeRef.current = onChange;
  onSaveRef.current = onSave;

  useEffect(() => {
    let cancelled = false;
    let instance: EditorViewInstance | null = null;
    setLoadError("");
    setReady(false);

    void (async () => {
      try {
        const [codemirror, stateModule, viewModule, themeModule, language] = await Promise.all([
          import("codemirror"),
          import("@codemirror/state"),
          import("@codemirror/view"),
          import("@codemirror/theme-one-dark"),
          loadLanguage(filePath),
        ]);
        if (cancelled || !hostRef.current) return;
        const { EditorState } = stateModule;
        const { EditorView, keymap } = viewModule;
        const theme = EditorView.theme({
          "&": { height: "100%", backgroundColor: "#0d1117", color: "#c9d1d9", fontSize: "12px" },
          "&.cm-focused": { outline: "none" },
          ".cm-scroller": { fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace", lineHeight: "1.65", overflow: "auto" },
          ".cm-content": { padding: "12px 0", caretColor: "#c9d1d9" },
          ".cm-gutters": { backgroundColor: "#0d1117", color: "#6e7681", border: "none" },
          ".cm-activeLineGutter": { backgroundColor: "#161b22" },
          ".cm-activeLine": { backgroundColor: "rgba(255,255,255,0.035)" },
          ".cm-cursor, .cm-dropCursor": { borderLeftColor: "#c9d1d9" },
          ".cm-selectionBackground, ::selection": { backgroundColor: "#264f78 !important" },
        }, { dark: true });
        instance = new EditorView({
          parent: hostRef.current,
          state: EditorState.create({
            doc: valueRef.current,
            extensions: [
              codemirror.basicSetup,
              themeModule.oneDark,
              theme,
              EditorState.tabSize.of(2),
              EditorView.lineWrapping,
              EditorView.contentAttributes.of({ "aria-label": ariaLabel }),
              keymap.of([{ key: "Mod-s", run: () => { onSaveRef.current(); return true; } }]),
              EditorView.updateListener.of((update) => {
                if (update.docChanged) onChangeRef.current(update.state.doc.toString());
              }),
              ...(language ? [language] : []),
            ],
          }),
        });
        viewRef.current = instance;
        setReady(true);
      } catch {
        if (!cancelled) setLoadError("Rich editor unavailable. Plain text editing remains enabled.");
      }
    })();

    return () => {
      cancelled = true;
      instance?.destroy();
      if (viewRef.current === instance) viewRef.current = null;
    };
  }, [ariaLabel, filePath]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || view.state.doc.toString() === value) return;
    view.dispatch({ changes: { from: 0, insert: value, to: view.state.doc.length } });
  }, [value]);

  return (
    <div className="relative min-h-0 flex-1 overflow-hidden bg-[#0d1117]">
      {loadError ? (
        <textarea
          aria-label={ariaLabel}
          className="h-full w-full resize-none bg-transparent p-3 font-mono text-xs leading-relaxed text-[#c9d1d9] outline-none"
          onChange={(event) => onChange(event.currentTarget.value)}
          spellCheck={false}
          value={value}
        />
      ) : (
        <>
          <div className="h-full w-full" ref={hostRef} />
          {!ready && <div aria-live="polite" className="absolute inset-x-3 top-3 text-[11px] text-[#8b949e]">Loading editor…</div>}
        </>
      )}
      {loadError && <span className="sr-only" role="status">{loadError}</span>}
    </div>
  );
};
