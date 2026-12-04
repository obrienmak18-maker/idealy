import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CookieNotice } from "../components/cookies/CookieNotice";
import { LegalPage } from "../components/pages/LegalPage";
import { ProductInfoPage } from "../components/pages/ProductInfoPage";

const pageMocks = vi.hoisted(() => ({
  language: "en" as "en" | "fr" | "es",
  setActivePage: vi.fn(),
  setIsMobileDrawerOpen: vi.fn(),
}));

vi.mock("../context/AppContext", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../context/AppContext")>();
  const { createContext } = await import("react");
  return {
    ...actual,
    AppContext: createContext({
      get language() {
        return pageMocks.language;
      },
    }),
    useApp: () => pageMocks,
  };
});

describe("localized information pages", () => {
  beforeEach(() => {
    pageMocks.language = "en";
    pageMocks.setActivePage.mockClear();
    pageMocks.setIsMobileDrawerOpen.mockClear();
    localStorage.clear();
  });

  it("switches documentation and support content with the interface language", () => {
    const { rerender } = render(<ProductInfoPage page="docs" />);
    expect(
      screen.getByRole("heading", { name: "A practical guide to Idealy." })
    ).toBeInTheDocument();
    expect(screen.getByText("Start a conversation")).toBeInTheDocument();

    pageMocks.language = "fr";
    rerender(<ProductInfoPage page="docs" />);
    expect(
      screen.getByRole("heading", { name: "Un guide pratique d’Idealy." })
    ).toBeInTheDocument();
    expect(screen.getByText("Démarrer une conversation")).toBeInTheDocument();
  });

  it("keeps legal terms marked as a draft and translates them", () => {
    const { rerender } = render(<LegalPage page="terms" />);
    expect(
      screen.getByRole("heading", { name: "Using Idealy responsibly." })
    ).toBeInTheDocument();
    expect(
      screen.getByText("Draft · review required before publication")
    ).toBeInTheDocument();

    pageMocks.language = "es";
    rerender(<LegalPage page="terms" />);
    expect(
      screen.getByRole("heading", { name: "Usa Idealy de forma responsable." })
    ).toBeInTheDocument();
    expect(
      screen.getByText("Borrador · requiere revisión antes de publicarse")
    ).toBeInTheDocument();
  });

  it("shows the cookie notice in the selected language and links to privacy", () => {
    pageMocks.language = "fr";
    render(<CookieNotice />);

    expect(screen.getByText("Stockage essentiel")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Politique de confidentialité" })
    );
    expect(pageMocks.setActivePage).toHaveBeenCalledWith("privacy");
  });
});
