import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const firebaseMocks = vi.hoisted(() => {
  const user = {
    email: "test@idealy.example",
    emailVerified: true,
    getIdToken: vi.fn().mockResolvedValue("firebase-test-token"),
    reload: vi.fn().mockResolvedValue(undefined),
    uid: "firebase-test-user",
  };
  const auth = {
    authStateReady: vi.fn().mockResolvedValue(undefined),
    currentUser: user as typeof user | null,
  };
  return {
    auth,
    createBackendSession: vi.fn().mockResolvedValue(undefined),
    ensureFirebaseConfigured: vi.fn().mockResolvedValue(true),
    getBearerToken: vi.fn().mockResolvedValue("firebase-test-token"),
    getFirebaseAuth: vi.fn(() => auth),
    user,
  };
});

vi.mock("../services/firebase", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../services/firebase")>();
  return {
    ...actual,
    createBackendSession: firebaseMocks.createBackendSession,
    ensureFirebaseConfigured: firebaseMocks.ensureFirebaseConfigured,
    getBearerToken: firebaseMocks.getBearerToken,
    getFirebaseAuth: firebaseMocks.getFirebaseAuth,
  };
});

import App from "../App";
import { AssistantRemoteService } from "../services/assistantRemote";
import { BackendHistoryService } from "../services/backendHistory";

describe("Idealy Application Suite", () => {
  beforeEach(() => {
    firebaseMocks.auth.currentUser = firebaseMocks.user;
    firebaseMocks.ensureFirebaseConfigured.mockResolvedValue(true);
    firebaseMocks.createBackendSession.mockResolvedValue(undefined);
    firebaseMocks.getBearerToken.mockResolvedValue("firebase-test-token");
    const originalFetch = global.fetch;
    vi.spyOn(global, "fetch").mockImplementation(async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.includes("/api/idealy/profile/onboarding")) {
        return new Response(JSON.stringify({ onboardingCompleted: true }), {
          headers: { "Content-Type": "application/json" },
          status: 200,
        });
      }
      return originalFetch(input, init);
    });
    window.history.replaceState({}, "", "/");
    localStorage.clear();
    localStorage.setItem("idealy_session", "active");
    vi.spyOn(BackendHistoryService, "listAndImport").mockResolvedValue({
      conversations: [],
      cursor: null,
      hasMore: false,
    });
    vi.spyOn(BackendHistoryService, "loadMessages").mockResolvedValue([]);
  });

  afterEach(() => {
    firebaseMocks.auth.currentUser = firebaseMocks.user;
    vi.restoreAllMocks();
  });

  it("restores a valid Firebase identity when the Studio route is opened directly", async () => {
    localStorage.clear();
    window.history.replaceState({}, "", "/studio");

    render(<App />);

    expect(
      await screen.findByPlaceholderText(/Message (à\s+)?Idealy/i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/Passez de l’idée/i)).not.toBeInTheDocument();
  });

  it("redirects a direct Studio visit to login when Firebase has no user", async () => {
    firebaseMocks.auth.currentUser = null;
    localStorage.clear();
    window.history.replaceState({}, "", "/studio");

    render(<App />);

    expect(
      await screen.findByText(/Welcome back|Heureux de vous revoir/i)
    ).toBeInTheDocument();
  });

  it("sends a new account to onboarding instead of marking it complete", async () => {
    localStorage.clear();
    window.history.replaceState({}, "", "/register");
    vi.mocked(global.fetch).mockImplementation(async (input) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.includes("/api/idealy/profile/onboarding")) {
        return new Response(
          JSON.stringify({ onboardingCompleted: false, way: "professional" }),
          { headers: { "Content-Type": "application/json" }, status: 200 }
        );
      }
      return new Response("{}", { status: 401 });
    });

    render(<App />);

    expect(
      await screen.findByText(
        /What do you want to create|Que souhaitez-vous créer/i,
        {},
        { timeout: 10_000 }
      )
    ).toBeInTheDocument();
    expect(localStorage.getItem("idealy_onboarding_completed")).toBe("false");
  }, 15_000);

  it("renders the core application layout and welcome message", async () => {
    render(<App />);
    await screen.findByPlaceholderText(/Message (à\s+)?Idealy/i);
    expect(screen.getAllByText(/Idealy/i).length).toBeGreaterThan(0);
    expect(
      screen.getAllByText(/New chat|Nouvelle discussion/i).length
    ).toBeGreaterThan(0);
    expect(
      await screen.findByPlaceholderText(/Message (à\s+)?Idealy/i)
    ).toBeInTheDocument();
  });

  it("preserves drafts across conversation changes", async () => {
    render(<App />);

    // Type in composer in current conversation
    const textarea = await screen.findByPlaceholderText(
      /Message (à\s+)?Idealy/i
    );
    fireEvent.change(textarea, {
      target: { value: "Brouillon test pour conv 1" },
    });
    expect(textarea).toHaveValue("Brouillon test pour conv 1");

    // Create a new conversation
    const [newConvBtn] = screen.getAllByTitle(
      /New chat|Nouvelle conversation/i
    );
    fireEvent.click(newConvBtn);

    // Verify draft is empty for the new conversation
    await waitFor(() => {
      expect(textarea).toHaveValue("");
    });

    // Type a different draft in new conversation
    fireEvent.change(textarea, { target: { value: "Brouillon pour conv 2" } });
    expect(textarea).toHaveValue("Brouillon pour conv 2");

    // Typing an unsent draft alone must NOT leak an empty "New chat" entry into the sidebar
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  }, 15_000);

  it("preserves drafts across real conversations after a message is sent", async () => {
    localStorage.setItem(
      "idealy_messages_v1",
      JSON.stringify([
        {
          content: "Premier projet réel",
          conversationId: "conv-welcome",
          createdAt: Date.now() - 1000,
          id: "msg-draft-anchor",
          mode: "chat",
          role: "user",
        },
      ])
    );

    render(<App />);
    const textarea = await screen.findByPlaceholderText(
      /Message (à\s+)?Idealy/i
    );
    fireEvent.change(textarea, {
      target: { value: "Brouillon test pour conv 1" },
    });
    const [newConvBtn] = screen.getAllByTitle(
      /New chat|Nouvelle conversation/i
    );
    fireEvent.click(newConvBtn);
    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Message (à\s+)?Idealy/i)).toHaveValue(
        ""
      );
    });

    const convList = screen.getByRole("list");
    const convTitleButtons = within(convList)
      .getAllByRole("button")
      .filter((btn) => !btn.getAttribute("aria-label")?.includes("Options"));
    const prevConv = convTitleButtons.find(
      (btn) => btn.getAttribute("aria-current") !== "true"
    );
    expect(prevConv).toBeDefined();
    if (prevConv) {
      fireEvent.click(prevConv);
      await waitFor(() => {
        expect(
          screen.getByPlaceholderText(/Message (à\s+)?Idealy/i)
        ).toHaveValue("Brouillon test pour conv 1");
      });
    }
  }, 15_000);

  it("keeps the workbench scoped to the active conversation", async () => {
    localStorage.setItem(
      "idealy_messages_v1",
      JSON.stringify([
        {
          content: "Créer une page de présentation",
          conversationId: "conv-welcome",
          createdAt: Date.now() - 1000,
          id: "message-old-project",
          mode: "chat",
          role: "user",
        },
      ])
    );
    localStorage.setItem(
      "idealy_artifacts_v1",
      JSON.stringify([
        {
          content:
            "<!doctype html><html><body><h1>Ancien projet</h1></body></html>",
          conversationId: "conv-welcome",
          createdAt: Date.now(),
          id: "artifact-old-project",
          language: "html",
          title: "index.html",
          type: "code",
        },
      ])
    );

    render(<App />);
    await screen.findByPlaceholderText(
      /Message (à\s+)?Idealy/i,
      {},
      { timeout: 15_000 }
    );

    expect(
      screen.getByLabelText("Espace de prévisualisation et de création")
    ).toBeInTheDocument();
    expect(screen.getByTitle(/Aperçu interactif/)).toBeInTheDocument();

    fireEvent.click(screen.getAllByTitle(/New chat|Nouvelle conversation/i)[0]);

    await waitFor(() => {
      expect(
        screen.queryByLabelText("Espace de prévisualisation et de création")
      ).not.toBeInTheDocument();
    });
    expect(screen.queryByTitle(/Aperçu interactif/)).not.toBeInTheDocument();
  }, 20_000);

  it("creates a fresh conversation when the current blank chat still owns an artifact", async () => {
    localStorage.setItem(
      "idealy_artifacts_v1",
      JSON.stringify([
        {
          content:
            "<!doctype html><html><body><h1>Ancien projet</h1></body></html>",
          conversationId: "conv-welcome",
          createdAt: Date.now(),
          id: "orphaned-artifact",
          language: "html",
          title: "index.html",
          type: "code",
        },
      ])
    );

    render(<App />);
    await screen.findByPlaceholderText(
      /Message (à\s+)?Idealy/i,
      {},
      { timeout: 10_000 }
    );
    expect(
      screen.getByLabelText("Espace de prévisualisation et de création")
    ).toBeInTheDocument();

    fireEvent.click(screen.getAllByTitle(/New chat|Nouvelle conversation/i)[0]);

    await waitFor(
      () => {
        expect(
          screen.queryByLabelText("Espace de prévisualisation et de création")
        ).not.toBeInTheDocument();
      },
      { timeout: 5000 }
    );
  }, 15_000);

  it("does not render the workbench on the settings page", async () => {
    localStorage.setItem(
      "idealy_artifacts_v1",
      JSON.stringify([
        {
          content:
            "<!doctype html><html><body><h1>Workspace</h1></body></html>",
          conversationId: "conv-welcome",
          createdAt: Date.now(),
          id: "artifact-settings-test",
          language: "html",
          title: "index.html",
          type: "code",
        },
      ])
    );
    render(<App />);
    await screen.findByPlaceholderText(
      /Message (à\s+)?Idealy/i,
      {},
      { timeout: 10_000 }
    );

    expect(
      screen.getByLabelText("Espace de prévisualisation et de création")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByTitle(/General|Paramètres généraux/i));

    await waitFor(
      () => {
        expect(
          screen.queryByLabelText("Espace de prévisualisation et de création")
        ).not.toBeInTheDocument();
      },
      { timeout: 5000 }
    );
  }, 15_000);

  it("opens and closes the command palette via Ctrl+K and Escape key", async () => {
    render(<App />);

    // Open command palette via keyboard shortcut Ctrl+K
    fireEvent.keyDown(window, { ctrlKey: true, key: "k" });

    await waitFor(() => {
      expect(
        screen.getByPlaceholderText(/Rechercher dans vos discussions/i)
      ).toBeInTheDocument();
    });

    // Press Escape to close
    fireEvent.keyDown(window, { key: "Escape" });

    await waitFor(() => {
      expect(
        screen.queryByPlaceholderText(/Rechercher dans vos discussions/i)
      ).not.toBeInTheDocument();
    });
  });

  it("sends a message and displays it in the conversation", async () => {
    const remoteStream = vi
      .spyOn(AssistantRemoteService, "streamResponse")
      .mockImplementation(async (options) => {
        options.callbacks.onChunk("Réponse simulée pour le test.");
        options.callbacks.onComplete?.();
      });
    render(<App />);

    const textarea = await screen.findByPlaceholderText(
      /Message (à\s+)?Idealy/i
    );
    fireEvent.change(textarea, {
      target: { value: "Spécification du module d'authentification" },
    });

    const sendBtn = screen.getByRole("button", {
      name: /Send message|Envoyer le message/i,
    });
    fireEvent.click(sendBtn);

    // Verify the user message and a fully completed local stream appear.
    await waitFor(() => {
      expect(
        screen.getAllByText("Spécification du module d'authentification").length
      ).toBeGreaterThan(0);
      expect(remoteStream).toHaveBeenCalledTimes(1);
    });
    expect(
      await screen.findByText("Réponse simulée pour le test.")
    ).toBeInTheDocument();
  });
});
