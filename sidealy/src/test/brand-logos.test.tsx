import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { getConnectorBrandLogo } from "../components/connectors/brand-logos";

describe("connector brand logos", () => {
  it.each([
    ["atlassian", "#0052CC"],
    ["discord", "#5865F2"],
    ["firebase", "#DD2C00"],
    ["gitlab", "#FC6D26"],
    ["shopify", "#7AB55C"],
  ])("renders the official %s color", (provider, color) => {
    const { container } = render(getConnectorBrandLogo(provider));
    expect(container.querySelector("svg")).toHaveAttribute("fill", color);
  });

  it("uses the multicolor Google Drive mark for both connector IDs", () => {
    for (const provider of ["google", "google-drive"]) {
      const { container } = render(getConnectorBrandLogo(provider));
      const fills = Array.from(container.querySelectorAll("svg path")).map(
        (path) => path.getAttribute("fill")
      );

      expect(fills).toContain("#0066DA");
      expect(fills).toContain("#00AC47");
      expect(fills).toContain("#FFBA00");
    }
  });

  it("uses the dedicated color marks for Figma and Google Cloud", () => {
    const figma = render(getConnectorBrandLogo("figma"));
    expect(
      Array.from(figma.container.querySelectorAll("svg path")).map((path) =>
        path.getAttribute("fill")
      )
    ).toEqual(
      expect.arrayContaining([
        "#F24E1E",
        "#FF7262",
        "#1ABCFE",
        "#0ACF83",
        "#A259FF",
      ])
    );

    const cloud = render(getConnectorBrandLogo("google-cloud"));
    expect(
      Array.from(cloud.container.querySelectorAll("svg path")).map((path) =>
        path.getAttribute("fill")
      )
    ).toEqual(
      expect.arrayContaining(["#4285F4", "#EA4335", "#FBBC05", "#34A853"])
    );
  });
});
