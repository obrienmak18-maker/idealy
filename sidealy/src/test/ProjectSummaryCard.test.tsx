import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Artifact } from "../types";
import { ProjectSummaryCard } from "../components/chat/ProjectSummaryCard";

vi.mock("../context/AppContext", () => ({
  useApp: () => ({
    activeConversation: { title: "Acme dashboard" },
    language: "en",
  }),
}));

const logoArtifact: Artifact = {
  content: '<svg xmlns="http://www.w3.org/2000/svg"><title>Acme</title></svg>',
  conversationId: "conversation-1",
  createdAt: 0,
  id: "logo-1",
  title: "public/brand/logo.svg",
  type: "code",
};

describe("ProjectSummaryCard", () => {
  it("uses the generated project logo and does not claim an unverified build is ready", () => {
    const { container } = render(<ProjectSummaryCard codeArtifacts={[logoArtifact]} />);

    expect(container.querySelector('img[src^="data:image/svg+xml"]')).toBeTruthy();
    expect(screen.getByText("Files generated")).toBeTruthy();
    expect(screen.queryByText("Project ready")).toBeNull();
  });

  it("shows only the real successful build status when verification passed", () => {
    render(
      <ProjectSummaryCard
        buildVerification={{ status: "passed", command: "npm run build" }}
        codeArtifacts={[logoArtifact]}
      />
    );

    expect(screen.getByText("Build verified")).toBeTruthy();
  });

  it("collapses the summary while keeping a control to reopen it", () => {
    render(<ProjectSummaryCard codeArtifacts={[logoArtifact]} />);
    fireEvent.click(screen.getByRole("button", { name: "Collapse project summary" }));

    expect(screen.queryByRole("button", { name: "Explore Code" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Reopen project summary" }));
    expect(screen.getByRole("button", { name: "Explore Code" })).toBeTruthy();
  });
});
