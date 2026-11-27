import { describe, expect, it } from "vitest";
import { resolveIdealyServiceState } from "../services/serviceHealth";

describe("Idealy service status", () => {
  it("does not treat configured credentials as a verified live connection", () => {
    expect(
      resolveIdealyServiceState(true, { mode: "configured", status: "configured" })
    ).toBe("configured");
  });

  it("reserves ready for an explicit live health result", () => {
    expect(resolveIdealyServiceState(true, { status: "ready" })).toBe("ready");
  });

  it("keeps demo mode distinct from a connected production service", () => {
    expect(resolveIdealyServiceState(true, { mode: "demo", status: "demo" })).toBe("demo");
  });

  it("treats failed and unknown responses as unavailable", () => {
    expect(resolveIdealyServiceState(false, { status: "configured" })).toBe("offline");
    expect(resolveIdealyServiceState(true, { status: "error" })).toBe("offline");
  });
});
