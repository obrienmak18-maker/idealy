import { describe, expect, it } from "vitest";
import { isStudioPreviewAllowed } from "../services/studioPreview";

describe("Studio preview access", () => {
  it("allows the preview query for local development", () => {
    expect(isStudioPreviewAllowed("?studio_preview=true", true)).toBe(true);
  });

  it("does not let the preview query bypass authentication in production", () => {
    expect(isStudioPreviewAllowed("?studio_preview=true", false)).toBe(false);
  });

  it("does not activate preview mode without its query parameter", () => {
    expect(isStudioPreviewAllowed("?theme=dark", true)).toBe(false);
  });
});
