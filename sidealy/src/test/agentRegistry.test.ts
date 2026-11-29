import { describe, expect, it } from "vitest";
import { getAgentsForWay, routeRun } from "../services/agentRegistry";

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
});
