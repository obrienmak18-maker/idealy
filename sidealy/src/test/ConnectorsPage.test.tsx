import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const firebaseMocks = vi.hoisted(() => ({
  authenticatedFetch: vi.fn(),
  getBearerToken: vi.fn().mockResolvedValue("test-bearer-xyz"),
}));

vi.mock("../services/firebase", () => ({
  authenticatedFetch: firebaseMocks.authenticatedFetch,
  getBearerToken: firebaseMocks.getBearerToken,
}));

vi.mock("../context/AppContext", () => ({
  useApp: () => ({
    language: "fr",
    setIsMobileDrawerOpen: vi.fn(),
  }),
}));

import { ConnectorsPage } from "../components/ConnectorsPage";

describe("ConnectorsPage Component & Security Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();

    firebaseMocks.authenticatedFetch.mockImplementation(
      async (url: string, _init?: RequestInit) => {
        const u = String(url);
        if (u.includes("/api/idealy/connectors/status")) {
          return new Response(
            JSON.stringify({
              integrations: [
                {
                  expiresAt: null,
                  connectionType: "oauth",
                  provider: "github",
                  serverReady: true,
                  status: "not_connected",
                },
              ],
            }),
            { headers: { "Content-Type": "application/json" }, status: 200 }
          );
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }
    );
  });

  it("renders the connectors page and displays connectors", async () => {
    render(<ConnectorsPage />);
    await waitFor(() => {
      expect(screen.getByText("Connecteurs & Outils")).toBeInTheDocument();
    });
    expect(screen.getByText("GitHub")).toBeInTheDocument();
  });

  it("offers provider sign-in without personal-token fields", async () => {
    render(<ConnectorsPage />);

    const githubCard = await screen.findByRole("button", { name: /GitHub/i });
    fireEvent.click(githubCard);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.queryByLabelText(/jeton|token|clé API|api key/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /paramètres avancés|tester|enregistrer/i })).not.toBeInTheDocument();
    expect(localStorage.getItem("idealy_connector_key_github")).toBeNull();
  });

  it("calls the server disconnect route when disconnecting a connector", async () => {
    // Start with GitHub connected
    firebaseMocks.authenticatedFetch.mockImplementation(async (url: string) => {
      if (String(url).includes("/api/idealy/connectors/status")) {
        return new Response(
          JSON.stringify({
            integrations: [
              {
                expiresAt: null,
                connectionType: "oauth",
                provider: "github",
                serverReady: true,
                status: "connected",
              },
            ],
          }),
          { headers: { "Content-Type": "application/json" }, status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    render(<ConnectorsPage />);

    const connectedGithubCard = await screen.findByRole("button", {
      name: /GitHub.*Connecté/i,
    });
    fireEvent.click(connectedGithubCard);

    // Mock disconnect endpoint
    let disconnectCalled = false;
    firebaseMocks.authenticatedFetch.mockImplementation(
      async (url: string, init?: RequestInit) => {
        if (String(url) === "/api/idealy/connectors/disconnect") {
          disconnectCalled = true;
          const body = JSON.parse(init?.body as string);
          expect(body.provider).toBe("github");
          return new Response(
            JSON.stringify({
              provider: "github",
              status: "not_connected",
              success: true,
            }),
            { headers: { "Content-Type": "application/json" }, status: 200 }
          );
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }
    );

    const disconnectBtn = await screen.findByRole("button", {
      name: /Déconnecter/i,
    });
    fireEvent.click(disconnectBtn);

    await waitFor(() => {
      expect(disconnectCalled).toBe(true);
    });

    expect(localStorage.getItem("idealy_connector_key_github")).toBeNull();
  });
});
