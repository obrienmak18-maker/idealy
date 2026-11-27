import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

type MockEditorProps = {
  ariaLabel: string;
  filePath: string;
  onChange: (value: string) => void;
  onSave: () => void;
  value: string;
};

vi.mock("../components/studio/CodeEditor", () => ({
  CodeEditor: ({ ariaLabel, onChange, value }: MockEditorProps) => (
    <textarea aria-label={ariaLabel} onChange={(event) => onChange(event.currentTarget.value)} value={value} />
  ),
}));

import { CodePane } from "../components/studio/code-pane";

describe("CodePane save lifecycle", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("keeps edits made while a previous version is being saved", async () => {
    let finishSave: (() => void) | undefined;
    const onSaveFile = vi.fn(
      () => new Promise<void>((resolve) => {
        finishSave = resolve;
      }),
    );

    render(
      <CodePane
        files={[{ content: "original", path: "src/App.tsx", version: 1 }]}
        onSaveFile={onSaveFile}
      />,
    );

    const editor = screen.getByRole("textbox", { name: "Éditeur de code pour src/App.tsx" });
    fireEvent.change(editor, { target: { value: "first edit" } });
    fireEvent.click(screen.getByRole("button", { name: /^(Save|Enregistrer)$/i }));
    await waitFor(() => expect(onSaveFile).toHaveBeenCalledWith("src/App.tsx", "first edit"));

    fireEvent.change(editor, { target: { value: "newer edit" } });
    await act(async () => {
      finishSave?.();
    });

    expect(editor).toHaveValue("newer edit");
    expect(screen.getByRole("button", { name: /^(Save|Enregistrer)$/i })).toBeEnabled();
  });

  it("keeps the draft and shows the backend error when persistence fails", async () => {
    const onSaveFile = vi.fn().mockRejectedValue(new Error("File version conflict"));

    render(
      <CodePane
        files={[{ content: "original", path: "src/App.tsx", version: 4 }]}
        onSaveFile={onSaveFile}
      />,
    );

    const editor = screen.getByRole("textbox", { name: "Éditeur de code pour src/App.tsx" });
    fireEvent.change(editor, { target: { value: "my unsaved draft" } });
    fireEvent.click(screen.getByRole("button", { name: /^(Save|Enregistrer)$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("File version conflict");
    expect(editor).toHaveValue("my unsaved draft");
    expect(screen.getByRole("button", { name: /^(Save|Enregistrer)$/i })).toBeEnabled();
    expect(screen.queryByText(/^(Saved|Enregistré)$/i)).not.toBeInTheDocument();
  });
});
