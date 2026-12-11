import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Composer } from "../components/chat/Composer";

const { mockAuthenticatedFetch } = vi.hoisted(() => ({
  mockAuthenticatedFetch: vi.fn(),
}));

const mockSendMessage = vi.fn();
let currentDraft = "";
const mockSetDraft = vi.fn((val: string | ((prev: string) => string)) => {
  if (typeof val === "function") {
    currentDraft = val(currentDraft);
  } else {
    currentDraft = val;
  }
});

vi.mock("../context/AppContext", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../context/AppContext")>();
  const { createContext } = await import("react");
  return {
    ...actual,
    AppContext: createContext({ language: "fr" }),
    useApp: () => ({
      deepThink: false,
      draft: currentDraft,
      generationStatus: "idle",
      language: "fr",
      sendMessage: mockSendMessage,
      setActivePage: vi.fn(),
      setDraft: mockSetDraft,
      stopGeneration: vi.fn(),
      userWay: "ninja",
      webSearch: false,
    }),
  };
});

vi.mock("../services/firebase", () => ({
  authenticatedFetch: mockAuthenticatedFetch,
}));

function installFakeDictationAudio() {
  const recorderDescriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "MediaRecorder"
  );
  const mediaDevicesDescriptor = Object.getOwnPropertyDescriptor(
    navigator,
    "mediaDevices"
  );
  const stoppedTracks = vi.fn();
  const stream = {
    getTracks: () => [{ stop: stoppedTracks }],
  } as unknown as MediaStream;

  class FakeMediaRecorder {
    state = "inactive";
    mimeType = "audio/webm";
    ondataavailable: ((event: { data: Blob }) => void) | null = null;
    onerror: (() => void) | null = null;
    onstop: (() => void) | null = null;

    start() {
      this.state = "recording";
    }

    stop() {
      this.state = "inactive";
      this.ondataavailable?.({
        data: new Blob([new Uint8Array(1200)], { type: this.mimeType }),
      });
      this.onstop?.();
    }
  }

  Object.defineProperty(globalThis, "MediaRecorder", {
    configurable: true,
    value: FakeMediaRecorder,
  });
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
  });

  return {
    restore() {
      if (recorderDescriptor) {
        Object.defineProperty(globalThis, "MediaRecorder", recorderDescriptor);
      } else {
        Reflect.deleteProperty(globalThis, "MediaRecorder");
      }
      if (mediaDevicesDescriptor) {
        Object.defineProperty(
          navigator,
          "mediaDevices",
          mediaDevicesDescriptor
        );
      } else {
        Reflect.deleteProperty(navigator, "mediaDevices");
      }
    },
    stoppedTracks,
  };
}

describe("Composer Component & Parasitic @agent Mention Stripping Contract", () => {
  beforeEach(() => {
    mockSendMessage.mockClear();
    mockSetDraft.mockClear();
    mockAuthenticatedFetch.mockReset();
    mockAuthenticatedFetch.mockResolvedValue(
      new Response("{}", { status: 401 })
    );
    currentDraft = "";
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("strips parasitic @agent mentions from text and routes agent in options payload", () => {
    currentDraft = "@Naruto crée une application de gestion de stock";

    render(<Composer placement="conversation" />);

    // Click Send button (accessible via title or aria-label)
    const sendBtn = screen.getByLabelText("Envoyer le message");
    fireEvent.click(sendBtn);

    expect(mockSendMessage).toHaveBeenCalledTimes(1);
    const [sentPrompt, attachments, options] = mockSendMessage.mock.calls[0];

    // 1. Parasitic @agent must be stripped from the prompt body
    expect(sentPrompt).toBe("crée une application de gestion de stock");
    expect(sentPrompt).not.toContain("@Naruto");

    // 2. Attachments should be empty
    expect(attachments).toEqual([]);

    // 3. Agent must be properly captured in metadata
    expect(options.agents).toContain("naruto");
  });

  it("handles @agent in the middle or end of the prompt and strips properly", () => {
    currentDraft = "Génère un composant React accessible @Sasuke s'il te plaît";

    render(<Composer placement="conversation" />);

    const sendBtn = screen.getByLabelText("Envoyer le message");
    fireEvent.click(sendBtn);

    expect(mockSendMessage).toHaveBeenCalledTimes(1);
    const [sentPrompt, , options] = mockSendMessage.mock.calls[0];

    expect(sentPrompt).toBe(
      "Génère un composant React accessible s'il te plaît"
    );
    expect(sentPrompt).not.toContain("@Sasuke");
    expect(options.agents).toContain("sasuke");
  });

  it("preserves standard prompts without agent mentions intact", () => {
    currentDraft = "Explique-moi comment fonctionne l'authentification OAuth2";

    render(<Composer placement="conversation" />);

    const sendBtn = screen.getByLabelText("Envoyer le message");
    fireEvent.click(sendBtn);

    expect(mockSendMessage).toHaveBeenCalledTimes(1);
    const [sentPrompt, , options] = mockSendMessage.mock.calls[0];

    expect(sentPrompt).toBe(
      "Explique-moi comment fonctionne l'authentification OAuth2"
    );
    expect(options.agents).toEqual([]);
  });

  it("keeps executable connectors visible when account status cannot be verified", async () => {
    mockAuthenticatedFetch.mockImplementation(
      async (input: RequestInfo | URL) => {
        if (input === "/api/idealy/connectors/status") {
          return new Response("{}", { status: 401 });
        }
        return new Response("{}", { status: 503 });
      }
    );

    render(<Composer placement="conversation" />);
    fireEvent.change(
      screen.getByRole("textbox", { name: "Message à Idealy" }),
      {
        target: { value: "/github" },
      }
    );

    const githubOption = await screen.findByRole("option", {
      name: /\/github.*GitHub/i,
    });
    expect(githubOption).toBeVisible();
    expect(
      await screen.findByText("Statut de connexion à vérifier")
    ).toBeVisible();
    expect(screen.getByRole("listbox")).toHaveClass(
      "w-[min(20rem,calc(100vw-2.5rem))]"
    );
  });

  it("shows configured connectors in the add menu and keeps planned providers out", async () => {
    mockAuthenticatedFetch.mockImplementation(
      async (input: RequestInfo | URL) => {
        if (input === "/api/idealy/connectors/status") {
          return new Response(JSON.stringify({ integrations: [] }), {
            status: 200,
          });
        }
        return new Response("{}", { status: 503 });
      }
    );

    render(<Composer placement="conversation" />);
    fireEvent.click(screen.getByRole("button", { name: "Ajouter au message" }));
    fireEvent.click(screen.getByRole("button", { name: "Connecteurs" }));

    const menu = within(screen.getByRole("dialog"));
    await waitFor(() =>
      expect(
        menu.getByRole("button", { name: /Supabase.*À connecter/i })
      ).toBeVisible()
    );
    expect(menu.getByRole("button", { name: /Stripe/i })).toBeVisible();
    expect(menu.getByRole("button", { name: /Figma/i })).toBeVisible();
    expect(menu.getByRole("button", { name: /Canva/i })).toBeVisible();
    expect(
      menu.queryByRole("button", { name: /PostgreSQL/i })
    ).not.toBeInTheDocument();
  });

  it("uses the authenticated server transcription path and inserts editable text without sending", async () => {
    const audio = installFakeDictationAudio();
    mockAuthenticatedFetch.mockImplementation(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        if (input === "/api/idealy/transcribe" && init?.method === "GET") {
          return new Response(JSON.stringify({ available: true }), {
            status: 200,
          });
        }
        if (input === "/api/idealy/transcribe" && init?.method === "POST") {
          return new Response(JSON.stringify({ text: "texte reconnu" }), {
            status: 200,
          });
        }
        return new Response("{}", { status: 401 });
      }
    );

    try {
      render(<Composer placement="conversation" />);
      fireEvent.click(
        screen.getByRole("button", { name: "Démarrer la dictée" })
      );

      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "Arrêter et transcrire" })
        ).toBeEnabled()
      );
      fireEvent.click(
        screen.getByRole("button", { name: "Arrêter et transcrire" })
      );

      await waitFor(() =>
        expect(
          mockAuthenticatedFetch.mock.calls.filter(
            ([url]) => url === "/api/idealy/transcribe"
          )
        ).toHaveLength(2)
      );
      const transcriptCalls = mockAuthenticatedFetch.mock.calls.filter(
        ([url]) => url === "/api/idealy/transcribe"
      );
      expect(transcriptCalls[0][1]).toMatchObject({
        cache: "no-store",
        method: "GET",
      });
      const [postUrl, postOptions] = transcriptCalls[1];
      expect(postUrl).toBe("/api/idealy/transcribe");
      expect(postOptions.method).toBe("POST");
      expect(postOptions.body).toBeInstanceOf(FormData);
      expect(postOptions.signal).toBeInstanceOf(AbortSignal);
      await waitFor(() => expect(currentDraft).toContain("texte reconnu"));
      expect(mockSendMessage).not.toHaveBeenCalled();
      expect(audio.stoppedTracks).toHaveBeenCalled();
    } finally {
      audio.restore();
    }
  });

  it("lets the user cancel an in-flight transcription without inserting or sending its result", async () => {
    currentDraft = "texte déjà saisi";
    const audio = installFakeDictationAudio();
    let finishRequest: ((response: Response) => void) | undefined;
    mockAuthenticatedFetch.mockImplementation(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        if (input === "/api/idealy/transcribe" && init?.method === "GET") {
          return new Response(JSON.stringify({ available: true }), {
            status: 200,
          });
        }
        if (input === "/api/idealy/transcribe" && init?.method === "POST") {
          return new Promise<Response>((resolve) => {
            finishRequest = resolve;
          });
        }
        return new Response("{}", { status: 401 });
      }
    );

    try {
      render(<Composer placement="conversation" />);
      fireEvent.click(
        screen.getByRole("button", { name: "Démarrer la dictée" })
      );
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "Arrêter et transcrire" })
        ).toBeEnabled()
      );
      fireEvent.click(
        screen.getByRole("button", { name: "Arrêter et transcrire" })
      );

      await waitFor(() => expect(finishRequest).toBeDefined());
      const postCall = mockAuthenticatedFetch.mock.calls.find(
        ([url, options]) =>
          url === "/api/idealy/transcribe" && options?.method === "POST"
      );
      const signal = postCall?.[1]?.signal as AbortSignal;
      fireEvent.click(
        screen.getByRole("button", { name: "Annuler la dictée" })
      );
      expect(signal.aborted).toBe(true);

      finishRequest?.(
        new Response(JSON.stringify({ text: "texte annulé" }), { status: 200 })
      );
      await waitFor(() =>
        expect(screen.getByText("Dictée annulée.")).toBeInTheDocument()
      );
      expect(currentDraft).toBe("texte déjà saisi");
      expect(mockSendMessage).not.toHaveBeenCalled();
    } finally {
      audio.restore();
    }
  });
});
