import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import type { Artifact } from "../types";
import { SlideViewer } from "../components/viewer/SlideViewer";

const makeArtifact = (content: string): Artifact => ({
  content,
  conversationId: "conversation-1",
  createdAt: 0,
  id: "artifact-1",
  title: "Idealy_Pitch_Deck.presentation",
  type: "presentation",
});

describe("SlideViewer", () => {
  it("renders structured presentation JSON as slide content", () => {
    render(
      <SlideViewer
        artifact={makeArtifact(
          JSON.stringify({
            title: "Studio Architecture",
            slides: [
              {
                title: "A coordinated team",
                subtitle: "Five agents build the product together.",
                bulletPoints: ["Architect plans", "Reviewer verifies"],
              },
            ],
          })
        )}
      />
    );

    expect(screen.getAllByText("A coordinated team")).toHaveLength(2);
    expect(screen.getByText("Five agents build the product together.")).toBeTruthy();
    expect(screen.getByText("• Architect plans")).toBeTruthy();
    expect(screen.queryByText(/"bulletPoints"/)).toBeNull();
  });

  it("does not present unrecognized JSON as a rendered slide", () => {
    render(<SlideViewer artifact={makeArtifact('{"unexpected":true}')} />);

    expect(
      screen.getByText(/cannot be previewed here/i)
    ).toBeTruthy();
    expect(screen.queryByText('{"unexpected":true}')).toBeNull();
  });

  it("handles an empty structured deck without leaking its JSON source", () => {
    render(<SlideViewer artifact={makeArtifact('{"slides":[]}')} />);

    expect(screen.getByText(/cannot be previewed here/i)).toBeTruthy();
    expect(screen.queryByText('{"slides":[]}')).toBeNull();
  });
});
