import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import type { Artifact } from "../types";
import { ImageViewer } from "../components/viewer/ImageViewer";
import { MarkdownViewer } from "../components/viewer/MarkdownViewer";
import { VideoPlayer } from "../components/viewer/VideoPlayer";
import { SpreadsheetViewer } from "../components/viewer/SpreadsheetViewer";
import { SlideViewer } from "../components/viewer/SlideViewer";

const artifact = (overrides: Partial<Artifact> = {}): Artifact => ({
  content: "",
  conversationId: "conversation-1",
  createdAt: 0,
  id: "artifact-1",
  title: "deliverable",
  type: "document",
  ...overrides,
});

describe("artifact viewer truthful states", () => {
  beforeEach(() => {
    window.HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
    window.HTMLMediaElement.prototype.pause = vi.fn();
  });

  it("reports a missing image source instead of implying a render is pending", () => {
    render(<ImageViewer artifact={artifact({ type: "image", title: "diagram.png" })} />);
    expect(screen.getByText(/no image source is available/i)).toBeTruthy();
  });

  it("reports a failed image load", () => {
    const { container } = render(
      <ImageViewer artifact={artifact({ type: "image", title: "diagram.png", url: "/diagram.png" })} />
    );
    fireEvent.error(container.querySelector("img")!);
    expect(screen.getByText(/image could not be loaded/i)).toBeTruthy();
  });

  it("renders large image with natural dimensions and supports zoom controls", () => {
    const sampleSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"><rect width="1920" height="1080" fill="#000"/></svg>`;
    const sampleUrl = `data:image/svg+xml,${encodeURIComponent(sampleSvg)}`;

    render(
      <ImageViewer
        artifact={artifact({
          type: "image",
          title: "architecture-hero.png",
          content: sampleUrl,
          metadata: { dimensions: { width: 1920, height: 1080 } },
        })}
      />
    );

    // Natural dimensions tag
    expect(screen.getByText("1920 × 1080 px")).toBeTruthy();
    expect(screen.getByText("100%")).toBeTruthy();

    const zoomInBtn = screen.getByRole("button", { name: "Zoom in" });
    const zoomOutBtn = screen.getByRole("button", { name: "Zoom out" });
    const resetBtn = screen.getByRole("button", { name: "Reset zoom" });

    // Zoom in (+25%) -> 125%
    fireEvent.click(zoomInBtn);
    expect(screen.getByText("125%")).toBeTruthy();

    // Zoom out (-25%) -> 100%
    fireEvent.click(zoomOutBtn);
    expect(screen.getByText("100%")).toBeTruthy();

    // Zoom in twice then reset
    fireEvent.click(zoomInBtn);
    fireEvent.click(zoomInBtn);
    expect(screen.getByText("150%")).toBeTruthy();
    fireEvent.click(resetBtn);
    expect(screen.getByText("100%")).toBeTruthy();
  });

  it("disables playback controls when no video source exists", () => {
    render(<VideoPlayer artifact={artifact({ type: "video", title: "demo.mp4" })} />);
    expect(screen.getByText(/no video source is available/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Play" })).toHaveProperty("disabled", true);
    expect(screen.getByRole("slider", { name: "Video progress" })).toHaveProperty("disabled", true);
  });

  it("renders real video source with operational play/pause and mute controls", () => {
    const sampleVideoUrl = "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4";
    const { container } = render(
      <VideoPlayer
        artifact={artifact({
          type: "video",
          title: "demo-recording.mp4",
          url: sampleVideoUrl,
        })}
      />
    );

    const videoEl = container.querySelector("video");
    expect(videoEl).toBeTruthy();
    expect(videoEl?.src).toBe(sampleVideoUrl);

    // Mock duration getter on the video element
    Object.defineProperty(videoEl, "duration", { value: 120, configurable: true, writable: true });

    const playBtn = screen.getByRole("button", { name: "Play" });
    expect(playBtn).not.toBeDisabled();

    // Trigger loaded metadata so duration is registered
    fireEvent.loadedMetadata(videoEl!);

    // Play action
    fireEvent.click(playBtn);
    expect(window.HTMLMediaElement.prototype.play).toHaveBeenCalled();

    // Mute toggle action (French localized label in component)
    const muteBtn = screen.getByRole("button", { name: "Couper le son" });
    fireEvent.click(muteBtn);
    expect(screen.getByRole("button", { name: "Rétablir le son" })).toBeTruthy();
  });

  it("renders markdown headings, tables, blockquotes, code blocks, and toggles source view", () => {
    const richMarkdown = `# Executive Summary
## Strategic Architecture
> Production-grade engineering verified across all layers.

| Tier | SLA | Latency |
| --- | --- | --- |
| Edge | 99.99% | < 50ms |
| Cloud | 99.95% | < 200ms |

\`\`\`typescript
export const config = { runtime: "edge" };
\`\`\`
`;
    render(
      <MarkdownViewer
        artifact={artifact({
          type: "markdown",
          content: richMarkdown,
          title: "architecture.md",
        })}
      />
    );

    // Headings
    expect(screen.getByRole("heading", { level: 1, name: "Executive Summary" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Strategic Architecture" })).toBeTruthy();

    // Blockquote
    expect(screen.getByText(/Production-grade engineering verified/i)).toBeTruthy();

    // Table
    expect(screen.getByRole("table")).toBeTruthy();
    expect(screen.getByText("Edge")).toBeTruthy();
    expect(screen.getByText("99.99%")).toBeTruthy();

    // Code block
    expect(screen.getByText(/export const config/i)).toBeTruthy();

    // Toggle source view
    const sourceBtn = screen.getByRole("button", { name: /Source Markdown/i });
    fireEvent.click(sourceBtn);

    // Should now show raw source content
    expect(screen.getByText(new RegExp("Strategic Architecture", "i"))).toBeTruthy();

    // Toggle back to rendered view
    const renderedBtn = screen.getByRole("button", { name: /Document mis en forme/i });
    fireEvent.click(renderedBtn);
    expect(screen.getByRole("heading", { level: 1, name: "Executive Summary" })).toBeTruthy();
  });

  it("renders spreadsheet with actual tabular data, line count badge, search filter, and export", () => {
    const csvContent = `ID,Department,QuarterlyBudget,Status
101,AI Core,$250000,Active
102,Platform Ops,$180000,Active
103,Growth Studio,$95000,Pending`;

    // Mock createObjectURL & revokeObjectURL for export
    const createObjectUrlMock = vi.fn().mockReturnValue("blob:csv-export");
    const revokeObjectUrlMock = vi.fn();
    global.URL.createObjectURL = createObjectUrlMock;
    global.URL.revokeObjectURL = revokeObjectUrlMock;

    render(
      <SpreadsheetViewer
        artifact={artifact({
          type: "spreadsheet",
          title: "finance_budget.csv",
          content: csvContent,
        })}
      />
    );

    // Header columns
    expect(screen.getByText("Department")).toBeTruthy();
    expect(screen.getByText("QuarterlyBudget")).toBeTruthy();
    expect(screen.getByText("Status")).toBeTruthy();

    // Row cells
    expect(screen.getByText("AI Core")).toBeTruthy();
    expect(screen.getByText("Platform Ops")).toBeTruthy();
    expect(screen.getByText("Growth Studio")).toBeTruthy();

    // Line count badge: "3 lignes · 4 colonnes"
    expect(screen.getByText(/3 lignes · 4 colonnes/i)).toBeTruthy();

    // Test filter input: search for "Growth"
    const searchInput = screen.getByLabelText("Filtrer les lignes");
    fireEvent.change(searchInput, { target: { value: "Growth" } });

    // Should only have Growth Studio visible, others filtered out
    expect(screen.getByText("Growth Studio")).toBeTruthy();
    expect(screen.queryByText("AI Core")).toBeNull();
    expect(screen.queryByText("Platform Ops")).toBeNull();
    expect(screen.getByText(/1 ligne · 4 colonnes/i)).toBeTruthy();

    // Test export CSV button
    const exportBtn = screen.getByRole("button", { name: /Exporter CSV/i });
    fireEvent.click(exportBtn);
    expect(createObjectUrlMock).toHaveBeenCalled();
  });

  it("navigates multi-slide presentation with buttons and keyboard arrows", () => {
    const presentationJson = JSON.stringify({
      title: "Idealy Studio Deck",
      slides: [
        {
          title: "Slide 1: Vision",
          subtitle: "AI Studio for modern teams",
          bulletPoints: ["Unified environment", "Live runtime"],
        },
        {
          title: "Slide 2: Architecture",
          subtitle: "Containerized execution",
          bulletPoints: ["Isolated sessions", "High fidelity previews"],
        },
        {
          title: "Slide 3: Impact",
          subtitle: "Production readiness",
          bulletPoints: ["Faster iteration", "Verified output"],
        },
      ],
    });

    render(
      <SlideViewer
        artifact={artifact({
          type: "presentation",
          title: "Idealy_Pitch.presentation",
          content: presentationJson,
        })}
      />
    );

    // Slide 1 active
    expect(screen.getByText("Slide 1 / 3")).toBeTruthy();
    expect(screen.getAllByText("Slide 1: Vision")).toHaveLength(2); // In header thumbnail and main slide
    expect(screen.getByText("• Unified environment")).toBeTruthy();

    const prevBtn = screen.getByRole("button", { name: "Slide précédente" });
    const nextBtn = screen.getByRole("button", { name: "Slide suivante" });

    // Prev is disabled on first slide
    expect(prevBtn).toBeDisabled();
    expect(nextBtn).not.toBeDisabled();

    // Click next -> Slide 2
    fireEvent.click(nextBtn);
    expect(screen.getByText("Slide 2 / 3")).toBeTruthy();
    expect(screen.getAllByText("Slide 2: Architecture")).toHaveLength(2);
    expect(prevBtn).not.toBeDisabled();
    expect(nextBtn).not.toBeDisabled();

    // Keyboard arrow right -> Slide 3
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByText("Slide 3 / 3")).toBeTruthy();
    expect(screen.getAllByText("Slide 3: Impact")).toHaveLength(2);
    expect(nextBtn).toBeDisabled();

    // Keyboard arrow left -> back to Slide 2
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(screen.getByText("Slide 2 / 3")).toBeTruthy();
  });
});
