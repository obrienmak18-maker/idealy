import { describe, expect, it } from "vitest";
import {
  parseMissionFileActivity,
  selectChatModel,
} from "../services/assistantRemote";

describe("selectChatModel", () => {
  const catalog = {
    defaultModel: "google/gemini-4-hydrogen",
    models: [
      { id: "deepseek/deepseek-v3.2" },
      { id: "google/gemini-4-hydrogen" },
    ],
  };

  it("uses the server default when no model is explicitly selected", () => {
    expect(selectChatModel(catalog)).toBe("google/gemini-4-hydrogen");
  });

  it("preserves an explicitly selected model only when it exists in the catalog", () => {
    expect(selectChatModel(catalog, "deepseek/deepseek-v3.2")).toBe(
      "deepseek/deepseek-v3.2"
    );
    expect(selectChatModel(catalog, "retired/model")).toBe(
      "google/gemini-4-hydrogen"
    );
  });

  it("uses server-side automatic selection when the catalog is unavailable", () => {
    expect(selectChatModel(null)).toBe("auto");
  });
});

describe("parseMissionFileActivity", () => {
  it("preserves recorded skill selection metadata for the activity UI", () => {
    const usage = [
      {
        agent: "designer",
        id: "idealy-ui-generation",
        name: "Idealy UI Generation",
        stage: "planning",
        version: "1.0.0",
      },
    ];
    expect(
      parseMissionFileActivity({
        eventType: "agent_started",
        missionId: "mission-123",
        payload: { skillUsage: usage },
        sequence: 4,
      })
    ).toEqual({
      eventType: "agent_started",
      missionId: "mission-123",
      payload: { skillUsage: usage },
      sequence: 4,
    });
  });

  it("rejects malformed envelope data and drops malformed payloads", () => {
    expect(
      parseMissionFileActivity({ eventType: "agent_started", sequence: NaN })
    ).toBeNull();
    expect(
      parseMissionFileActivity({
        eventType: "file_saved",
        missionId: "mission-123",
        payload: ["unexpected"],
        sequence: 5,
      })
    ).toEqual({
      eventType: "file_saved",
      missionId: "mission-123",
      sequence: 5,
    });
  });
});
