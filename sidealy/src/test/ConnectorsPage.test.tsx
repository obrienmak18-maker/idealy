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

vi.mock("../context/AppContext", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../context/AppContext")>();
  const { createContext } = await import("react");
  const appState = { language: "fr", setIsMobileDrawerOpen: vi.fn() };
  return {
    ...actual,
    AppContext: createContext(appState),
    useApp: () => appState,
  };
});

import { ConnectorsPage } from "../components/ConnectorsPage";

describe("ConnectorsPage Component & Security Suite", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();

    firebaseMocks.authenticatedFetch.mockImplementation(
      async (url: string, _init?: RequestInit) => {
        const u = String(url);
        if (u === "/api/idealy/connectors") {
          return new Response(
            JSON.stringify({
              connectors: [
                {
                  auth: "oauth2",
                  availability: "configured",
                  category: "code",
                  description: "Connect GitHub repositories.",
                  id: "github",
                  label: "GitHub",
                  operations: [],
                  requiresServerConfiguration: true,
                },
                {
                  auth: "api-key",
                  availability: "configured",
                  category: "data",
                  description: "Search the web with Exa.",
                  id: "exa",
                  label: "Exa Semantic Search",
                  operations: [],
                  requiresServerConfiguration: true,
                },
                {
                  auth: "api-key",
                  availability: "configured",
                  category: "design",
                  description: "Search server-configured stock photos.",
                  id: "pexels",
                  label: "Pexels",
                  operations: [],
                  requiresServerConfiguration: true,
                },
                {
                  auth: "oauth2",
                  availability: "planned",
                  category: "communication",
                  description: "Connect Slack.",
                  id: "slack",
                  label: "Slack",
                  operations: [],
                  requiresServerConfiguration: true,
                },
              ],
            }),
            { headers: { "Content-Type": "application/json" }, status: 200 }
          );
        }
        if (u.includes("/api/idealy/connectors/status")) {
          return new Response(
            JSON.stringify({
              integrations: [
                {
                  connectionType: "oauth",
                  expiresAt: null,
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
    expect(screen.getByText("Slack")).toBeInTheDocument();
    expect(screen.queryByText("Exa Semantic Search")).not.toBeInTheDocument();
    expect(screen.queryByText("Pexels")).not.toBeInTheDocument();
  });

  it("shows Google Drive only once when the API returns both legacy IDs", async () => {
    firebaseMocks.authenticatedFetch.mockImplementation(async (url: string) => {
      if (String(url) === "/api/idealy/connectors") {
        const connector = (id: string) => ({
          auth: "oauth2",
          availability: "configured",
          category: "data",
          description: "Connect Google Drive.",
          id,
          label: "Google Drive",
          operations: [],
          requiresServerConfiguration: true,
        });
        return new Response(
          JSON.stringify({
            connectors: [connector("google"), connector("google-drive")],
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          integrations: [
            {
              connectionType: "oauth",
              expiresAt: null,
              provider: "google-drive",
              serverReady: true,
              status: "not_connected",
            },
          ],
        }),
        { status: 200 }
      );
    });

    render(<ConnectorsPage />);

    await screen.findByRole("button", { name: /Google Drive/i });
    expect(
      screen.getAllByRole("button", { name: /Google Drive/i })
    ).toHaveLength(1);
  });

  it("preserves built-in connectors when the server returns a partial catalog", async () => {
    firebaseMocks.authenticatedFetch.mockImplementation(async (url: string) => {
      if (String(url) === "/api/idealy/connectors") {
        return new Response(
          JSON.stringify({
            connectors: [
              {
                auth: "oauth2",
                availability: "configured",
                category: "code",
                description: "Connect GitHub repositories.",
                id: "github",
                label: "GitHub",
                operations: [],
                requiresServerConfiguration: true,
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ integrations: [] }), {
        status: 200,
      });
    });

    render(<ConnectorsPage />);

    expect(
      await screen.findByRole("button", { name: /GitHub/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Supabase/i })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Pexels/i })
    ).not.toBeInTheDocument();
  });

  it("shows the local catalog immediately while account status is loading", async () => {
    let releaseStatus: (response: Response) => void = () => {};
    let statusRequestStarted = false;
    firebaseMocks.authenticatedFetch.mockImplementation(async (url: string) => {
      if (String(url) === "/api/idealy/connectors") {
        return new Response(JSON.stringify({ connectors: [] }), {
          status: 200,
        });
      }
      if (String(url).includes("/api/idealy/connectors/status")) {
        statusRequestStarted = true;
        return await new Promise<Response>((resolve) => {
          releaseStatus = resolve;
        });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    render(<ConnectorsPage />);

    expect(screen.getByRole("button", { name: /GitHub/i })).toBeInTheDocument();
    await waitFor(() => expect(statusRequestStarted).toBe(true));

    releaseStatus(
      new Response(JSON.stringify({ integrations: [] }), { status: 200 })
    );
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /GitHub/i })
      ).toBeInTheDocument();
    });
  });

  it("keeps all server connectors visible when the catalog and status APIs fail", async () => {
    firebaseMocks.authenticatedFetch.mockImplementation(
      async () =>
        new Response(JSON.stringify({ error: "unavailable" }), { status: 503 })
    );

    render(<ConnectorsPage />);

    for (const connector of [
      "GitHub",
      "Canva",
      "Figma",
      "Google Drive",
      "Notion",
      "Slack",
      "Vercel",
      "Stripe",
      "Supabase",
      "Google Cloud",
      "PostgreSQL",
      "GitLab",
      "Atlassian",
      "Discord",
      "Shopify",
    ]) {
      expect(
        screen.getByRole("button", { name: new RegExp(connector, "i") })
      ).toBeInTheDocument();
    }
  });

  it("does not make a planned connector connectable when server credentials exist", async () => {
    firebaseMocks.authenticatedFetch.mockImplementation(async (url: string) => {
      if (String(url) === "/api/idealy/connectors") {
        return new Response(
          JSON.stringify({
            connectors: [
              {
                auth: "oauth2",
                availability: "planned",
                category: "design",
                description: "Connect Canva.",
                id: "canva",
                label: "Canva",
                operations: [],
                requiresServerConfiguration: true,
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          integrations: [
            {
              connectionType: "oauth",
              expiresAt: null,
              provider: "canva",
              serverReady: true,
              status: "disconnected",
            },
          ],
        }),
        { status: 200 }
      );
    });

    render(<ConnectorsPage />);
    fireEvent.click(
      await screen.findByRole("button", { name: /Canva.*prévu/i })
    );

    expect(
      screen.getByText("Ce connecteur n’est pas encore disponible.")
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /connecter avec canva/i })
    ).not.toBeInTheDocument();
  });

  it("hides internal services and explains setup problems without exposing secret names", async () => {
    firebaseMocks.authenticatedFetch.mockImplementation(async (url: string) => {
      if (String(url) === "/api/idealy/connectors") {
        return new Response(JSON.stringify({ connectors: [] }), {
          status: 200,
        });
      }
      return new Response(
        JSON.stringify({
          integrations: [
            {
              connectionType: "oauth",
              expiresAt: null,
              missingRequirements: [
                "INTEGRATION_ENCRYPTION_KEY (base64/base64url, 32 bytes)",
              ],
              provider: "github",
              serverReady: false,
              status: "configuration_required",
            },
          ],
        }),
        { status: 200 }
      );
    });

    render(<ConnectorsPage />);

    const githubCard = await screen.findByRole("button", {
      name: /GitHub.*connexion sécurisée/i,
    });
    fireEvent.click(githubCard);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toHaveTextContent(
      /connexion sécurisée à ce service/i
    );
    expect(
      screen.queryByText(/INTEGRATION_ENCRYPTION_KEY/)
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Exa Semantic Search")).not.toBeInTheDocument();
    expect(screen.queryByText("Fal.ai Flux.1")).not.toBeInTheDocument();
    expect(screen.queryByText("Pexels")).not.toBeInTheDocument();
    expect(screen.queryByText("Google Stitch")).not.toBeInTheDocument();
  });

  it("keeps the public catalog visible when account status cannot be verified", async () => {
    firebaseMocks.authenticatedFetch.mockImplementation(async (url: string) => {
      if (String(url) === "/api/idealy/connectors") {
        return new Response(
          JSON.stringify({
            connectors: [
              {
                auth: "oauth2",
                availability: "configured",
                category: "code",
                description: "Connect GitHub.",
                id: "github",
                label: "GitHub",
                operations: [],
                requiresServerConfiguration: true,
              },
            ],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ error: "unauthorized" }), {
        status: 401,
      });
    });

    render(<ConnectorsPage />);

    expect(
      await screen.findByRole("button", {
        name: /GitHub.*statut des connecteurs est indisponible/i,
      })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/catalogue est disponible.*vérifier/i)
    ).toBeInTheDocument();
  });

  it("falls back to the local connector catalog when the public response is empty", async () => {
    firebaseMocks.authenticatedFetch.mockImplementation(async (url: string) => {
      if (String(url) === "/api/idealy/connectors") {
        return new Response(JSON.stringify({ connectors: [] }), {
          status: 200,
        });
      }
      return new Response(JSON.stringify({ integrations: [] }), {
        status: 200,
      });
    });

    render(<ConnectorsPage />);

    expect(
      await screen.findByRole("button", { name: /GitHub/i })
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Le catalogue n’a pas pu être actualisé. La copie enregistrée s’affiche."
      )
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Aucun connecteur disponible")
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("IDEALY", { exact: true })
    ).not.toBeInTheDocument();
  });

  it("offers provider sign-in without personal-token fields", async () => {
    render(<ConnectorsPage />);

    const githubCard = await screen.findByRole("button", { name: /GitHub/i });
    fireEvent.click(githubCard);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(
      screen.queryByLabelText(/jeton|token|clé API|api key/i)
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: /paramètres avancés|tester|enregistrer/i,
      })
    ).not.toBeInTheDocument();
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
                connectionType: "oauth",
                expiresAt: null,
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
