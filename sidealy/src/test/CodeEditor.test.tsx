import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CodeEditor } from "../components/studio/CodeEditor";

describe("CodeEditor", () => {
  it("loads a real language-aware editor with line numbers and its accessible name", async () => {
    const onChange = vi.fn();
    const onSave = vi.fn();
    const rangePrototype = Range.prototype;
    const oldGetClientRects = rangePrototype.getClientRects;
    const oldGetBoundingClientRect = rangePrototype.getBoundingClientRect;
    rangePrototype.getClientRects = (() => [] as unknown as DOMRectList) as typeof rangePrototype.getClientRects;
    rangePrototype.getBoundingClientRect = (() => new DOMRect()) as typeof rangePrototype.getBoundingClientRect;
    render(
      <CodeEditor
        ariaLabel="Editor for App.tsx"
        filePath="src/App.tsx"
        onChange={onChange}
        onSave={onSave}
        value={'const App = () => <main>Ready</main>;'}
      />,
    );

    const editor = await screen.findByRole("textbox", { name: "Editor for App.tsx" }, { timeout: 10_000 });
    expect(editor).toHaveAttribute("contenteditable", "true");
    await waitFor(() => expect(document.querySelector(".cm-lineNumbers")).toBeInTheDocument());
    const renderedLine = document.querySelector(".cm-editor .cm-line");
    expect(renderedLine?.textContent).toContain("const App");
    expect(renderedLine?.querySelector("span")).toBeInTheDocument();
    fireEvent.keyDown(editor, { key: "s", ctrlKey: true });
    expect(onSave).toHaveBeenCalledOnce();
    rangePrototype.getClientRects = oldGetClientRects;
    rangePrototype.getBoundingClientRect = oldGetBoundingClientRect;
  }, 15_000);
});
