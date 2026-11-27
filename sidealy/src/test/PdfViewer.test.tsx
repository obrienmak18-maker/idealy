import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Artifact } from "../types";
import { PdfViewer } from "../components/viewer/PdfViewer";

vi.mock("pdfjs-dist", () => {
  return {
    GlobalWorkerOptions: { workerSrc: "" },
    getDocument: vi.fn().mockReturnValue({
      promise: Promise.resolve({
        numPages: 3,
        getPage: vi.fn().mockImplementation((num: number) =>
          Promise.resolve({
            getViewport: () => ({ width: 600, height: 800 }),
            render: () => ({
              promise: Promise.resolve(),
              cancel: vi.fn(),
            }),
          })
        ),
        destroy: vi.fn().mockResolvedValue(undefined),
      }),
      destroy: vi.fn().mockResolvedValue(undefined),
    }),
  };
});

vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url", () => ({
  default: "blob:mock-worker",
}));

function makeArtifact(content: string): Artifact {
  return {
    content,
    conversationId: "conversation-1",
    createdAt: 0,
    id: "artifact-pdf-1",
    mimeType: "application/pdf",
    title: "report.pdf",
    type: "pdf",
  };
}

describe("PdfViewer", () => {
  it("explains when the supplied PDF is malformed instead of showing a blank page", async () => {
    render(<PdfViewer artifact={makeArtifact("this is not a PDF")} />);

    expect(await screen.findByRole("status")).toHaveAccessibleName(
      "Aperçu PDF indisponible : report.pdf",
    );
    expect(screen.getByText(/ne contient pas de fichier PDF lisible/i)).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("rejects a malformed percent-encoded PDF data URI safely", async () => {
    render(<PdfViewer artifact={makeArtifact("data:application/pdf,%E0%A4%A")} />);

    expect(await screen.findByRole("status")).toBeInTheDocument();
    expect(screen.getByText(/ne contient pas de fichier PDF lisible/i)).toBeInTheDocument();
  });

  it("navigates pages forward and backward in a multi-page PDF document", async () => {
    const validPdf = "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF";
    render(<PdfViewer artifact={makeArtifact(validPdf)} />);

    // Waits for the PDF document to resolve and show page 1 of 3
    expect(await screen.findByText("1 / 3")).toBeInTheDocument();

    const prevButton = screen.getByRole("button", { name: "Previous page" });
    const nextButton = screen.getByRole("button", { name: "Next page" });

    // Page 1: Previous is disabled, Next is enabled
    expect(prevButton).toBeDisabled();
    expect(nextButton).not.toBeDisabled();

    // Click Next page -> page 2
    fireEvent.click(nextButton);
    expect(await screen.findByText("2 / 3")).toBeInTheDocument();
    expect(prevButton).not.toBeDisabled();
    expect(nextButton).not.toBeDisabled();

    // Click Next page -> page 3 (last page)
    fireEvent.click(nextButton);
    expect(await screen.findByText("3 / 3")).toBeInTheDocument();
    expect(nextButton).toBeDisabled();
    expect(prevButton).not.toBeDisabled();

    // Click Previous page -> back to page 2
    fireEvent.click(prevButton);
    expect(await screen.findByText("2 / 3")).toBeInTheDocument();
  });
});
