import { describe, expect, it } from "vitest";
import {
  buildRunForMessage,
  getAgentsForWay,
  routeRun,
} from "../services/agentRegistry";

describe("profile Way routing", () => {
  it("does not infer a Way from a missing profile preference", () => {
    expect(getAgentsForWay()).toEqual([]);
    expect(getAgentsForWay(null)).toEqual([]);
    expect(
      routeRun("Build a product dashboard", { mode: "produce" }).agents
    ).toEqual([expect.objectContaining({ id: "alvin" })]);
  });

  it("uses the requested profile Way when one is present", () => {
    expect(getAgentsForWay("professional")[0]?.id).toBe("daniel");
    expect(
      routeRun("Build a product dashboard", {
        mode: "produce",
        wayId: "professional",
      }).agents.map((agent) => agent.id)
    ).toEqual(["daniel", "kevin", "bill"]);
  });

  it("keeps a user-selected agent as the visible speaker", () => {
    const run = buildRunForMessage("Hello", "Hi there", {
      explicitAgent: "naruto",
      wayId: "ninja",
    });

    expect(run.mode).toBe("solo");
    expect(run.turns.map((turn) => turn.agentId)).toEqual(["naruto"]);
  });
});
