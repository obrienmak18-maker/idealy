import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccountChip, formatPlanName } from "../components/layout/AccountChip";

const firebaseMocks = vi.hoisted(() => {
  const user = {
    displayName: "Alex Founder",
    email: "founder@idealy.run",
    uid: "firebase-user-1",
  };
  const authStateReady = vi.fn().mockResolvedValue(undefined);
  const onAuthStateChanged = vi.fn();
  const authenticatedFetch = vi.fn();
  return {
    authStateReady,
    authenticatedFetch,
    ensureFirebaseConfigured: vi.fn().mockResolvedValue(true),
    onAuthStateChanged,
    signOutFirebase: vi.fn().mockResolvedValue(undefined),
    user,
  };
});

firebaseMocks.onAuthStateChanged.mockImplementation(
  (listener: (user: typeof firebaseMocks.user | null) => void) => {
    listener(firebaseMocks.user);
    return vi.fn();
  }
);
firebaseMocks.authenticatedFetch.mockImplementation(
  async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/preferences")) {
      return {
        json: async () => ({
          accountEmail: "founder@idealy.run",
          displayName: "Alex Founder",
        }),
        ok: true,
        status: 200,
      } as Response;
    }
    if (url.includes("/power")) {
      return {
        json: async () => ({ plan: "pro" }),
        ok: true,
        status: 200,
      } as Response;
    }
    return { json: async () => ({}), ok: false, status: 404 } as Response;
  }
);

vi.mock("../context/AppContext", () => ({
  useApp: () => ({
    language: "fr",
    openConfirmModal: vi.fn(),
    setActivePage: vi.fn(),
    setIsCommandPaletteOpen: vi.fn(),
    setTheme: vi.fn(),
    theme: "dark",
  }),
}));

vi.mock("../services/firebase", () => ({
  authenticatedFetch: firebaseMocks.authenticatedFetch,
  ensureFirebaseConfigured: firebaseMocks.ensureFirebaseConfigured,
  getFirebaseAuth: () => ({
    authStateReady: firebaseMocks.authStateReady,
    currentUser: firebaseMocks.user,
    onAuthStateChanged: firebaseMocks.onAuthStateChanged,
  }),
  signOutFirebase: firebaseMocks.signOutFirebase,
}));

describe("AccountChip Plan Formatting & Session Handling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    firebaseMocks.ensureFirebaseConfigured.mockResolvedValue(true);
    firebaseMocks.onAuthStateChanged.mockImplementation(
      (listener: (user: typeof firebaseMocks.user | null) => void) => {
        listener(firebaseMocks.user);
        return vi.fn();
      }
    );
    firebaseMocks.authenticatedFetch.mockImplementation(
      async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/preferences")) {
          return {
            json: async () => ({
              accountEmail: "founder@idealy.run",
              displayName: "Alex Founder",
            }),
            ok: true,
            status: 200,
          } as Response;
        }
        if (url.includes("/power")) {
          return {
            json: async () => ({ plan: "pro" }),
            ok: true,
            status: 200,
          } as Response;
        }
        return { json: async () => ({}), ok: false, status: 404 } as Response;
      }
    );
  });

  describe("formatPlanName()", () => {
    it("formats Free Tier in French, English, and Spanish", () => {
      expect(formatPlanName(undefined, "fr")).toBe("Compte Gratuit");
      expect(formatPlanName(null, "fr")).toBe("Compte Gratuit");
      expect(formatPlanName("", "fr")).toBe("Compte Gratuit");
      expect(formatPlanName(undefined, "en")).toBe("Free Tier");
      expect(formatPlanName(null, "en")).toBe("Free Tier");
      expect(formatPlanName(undefined, "es")).toBe("Plan Gratuito");
      expect(formatPlanName(null, "es")).toBe("Plan Gratuito");
    });

    it("formats Pro, Business, and Enterprise plans case-insensitively", () => {
      expect(formatPlanName("pro", "fr")).toBe("Plan Pro");
      expect(formatPlanName("PRO", "en")).toBe("Plan Pro");
      expect(formatPlanName("Business", "es")).toBe("Plan Business");
      expect(formatPlanName("enterprise", "fr")).toBe("Plan Enterprise");
      expect(formatPlanName("ENTERPRISE", "es")).toBe("Plan Enterprise");
    });

    it("falls back to the free tier for unknown plan identifiers", () => {
      expect(formatPlanName("custom_legacy_plan", "fr")).toBe("Compte Gratuit");
      expect(formatPlanName("tier_unknown", "en")).toBe("Free Tier");
      expect(formatPlanName("random", "es")).toBe("Plan Gratuito");
    });
  });

  it("renders the Firebase-authenticated user and server plan", async () => {
    render(<AccountChip onOpenSettings={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByText("Alex Founder")).toBeInTheDocument();
      expect(screen.getByText("Plan Pro")).toBeInTheDocument();
    });
    expect(screen.queryByText("Connecté")).not.toBeInTheDocument();
  });

  it("keeps the Firebase session active and shows Notifications in menu when profile returns 401", async () => {
    firebaseMocks.authenticatedFetch.mockImplementation(async () => {
      return {
        json: async () => ({}),
        ok: false,
        status: 401,
      } as Response;
    });

    render(<AccountChip onOpenSettings={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByText("Alex Founder")).toBeInTheDocument();
      expect(screen.getByText("Compte Gratuit")).toBeInTheDocument();
    });
    expect(screen.queryByText("Connecté")).not.toBeInTheDocument();
    expect(screen.queryByText("Non connecté")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Menu du profil utilisateur" })
    ).toBeEnabled();
    fireEvent.click(
      screen.getByRole("button", { name: "Menu du profil utilisateur" })
    );
    expect(screen.getByText("founder@idealy.run")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Notifications" })
    ).toBeInTheDocument();
  });
});
