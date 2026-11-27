import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AssistantActivity } from "../components/chat/AssistantActivity";

describe("AssistantActivity skill visibility", () => {
  it("shows only skill guidance recorded on real agent start events", () => {
    render(
      <AssistantActivity
        fileEvents={[
          {
            eventType: "agent_started",
            missionId: "mission-1",
            sequence: 1,
            payload: {
              skillUsage: [
                {
                  id: "idealy-ui-generation",
                  name: "Idealy UI Generation",
                  version: "1.0.0",
                  agent: "designer",
                  stage: "planning",
                },
                {
                  id: "idealy-ui-generation",
                  name: "Idealy UI Generation",
                  version: "1.0.0",
                  agent: "builder",
                  stage: "implementation",
                },
                { id: "invalid", name: "Incomplete" },
              ],
            },
          },
        ]}
      />,
    );

    expect(screen.getByRole("region", { name: "Guides sent to agents" })).toBeTruthy();
    expect(screen.getByText("Idealy UI Generation")).toBeTruthy();
    expect(screen.getByText(/Designer, Builder/)).toBeTruthy();
    expect(screen.queryByText("invalid")).toBeNull();
  });

  it("does not show a skill panel without a recorded selection", () => {
    render(
      <AssistantActivity
        fileEvents={[
          { eventType: "agent_started", missionId: "mission-1", sequence: 1, payload: {} },
        ]}
      />,
    );

    expect(screen.queryByRole("region", { name: "Guides sent to agents" })).toBeNull();
  });
});
