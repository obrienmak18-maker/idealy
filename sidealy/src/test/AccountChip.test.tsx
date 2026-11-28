import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AccountChip, formatPlanName } from "../components/layout/AccountChip";

const firebaseMocks = vi.hoisted(() => {
  const user = {
    uid: "firebase-user-1",
    email: "founder@idealy.run",
    displayName: "Alex Founder",
  };
  const authStateReady = vi.fn().mockResolvedValue(undefined);
  const onAuthStateChanged = vi.fn();
  const authenticatedFetch = vi.fn();
  return {
    user,
    authStateReady,
    onAuthStateChanged,
    authenticatedFetch,
    ensureFirebaseConfigured: vi.fn().mockResolvedValue(true),
    signOutFirebase: vi.fn().mockResolvedValue(undefined),
  };
});

firebaseMocks.onAuthStateChanged.mockImplementation(
  (listener: (user: typeof firebaseMocks.user | null) => void) => {
    listener(firebaseMocks.user);
    return vi.fn();
  },
);
firebaseMocks.authenticatedFetch.mockImplementation(async (input: RequestInfo | URL) => {
  const url = String(input);
  if (url.includes("/preferences")) {
    return {
      ok: true,
      status: 200,
      json: async () => ({
        accountEmail: "founder@idealy.run",
        displayName: "Alex Founder",
      }),
    } as Response;
  }
  if (url.includes("/power")) {
    return {
      ok: true,
      status: 200,
      json: async () => ({ plan: "pro" }),
    } as Response;
  }
  return { ok: false, status: 404, json: async () => ({}) } as Response;
});

vi.mock("../context/AppContext", () => ({
  useApp: () => ({
    language: "fr",
    theme: "dark",
    setTheme: vi.fn(),
    setActivePage: vi.fn(),
    setIsCommandPaletteOpen: vi.fn(),
  }),
}));

vi.mock("../services/firebase", () => ({
  authenticatedFetch: firebaseMocks.authenticatedFetch,
  ensureFirebaseConfigured: firebaseMocks.ensureFirebaseConfigured,
  getFirebaseAuth: () => ({
    currentUser: firebaseMocks.user,
    authStateReady: firebaseMocks.authStateReady,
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
      },
    );
    firebaseMocks.authenticatedFetch.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/preferences")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ accountEmail: "founder@idealy.run", displayName: "Alex Founder" }),
        } as Response;
      }
      if (url.includes("/power")) {
        return { ok: true, status: 200, json: async () => ({ plan: "pro" }) } as Response;
      }
      return { ok: false, status: 404, json: async () => ({}) } as Response;
    });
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

    it("formats Pro plan consistently", () => {
      expect(formatPlanName("pro", "fr")).toBe("Plan Pro");
      expect(formatPlanName("PRO", "en")).toBe("Plan Pro");
      expect(formatPlanName("Pro", "es")).toBe("Plan Pro");
    });

    it("formats Business plan consistently", () => {
      expect(formatPlanName("business", "fr")).toBe("Plan Business");
      expect(formatPlanName("BUSINESS", "en")).toBe("Plan Business");
    });

    it("formats Enterprise plan consistently", () => {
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
      expect(screen.getByText("Connecté")).toBeInTheDocument();
    });
  });

  it("keeps the Firebase session connected when the profile endpoint returns 401", async () => {
    firebaseMocks.authenticatedFetch.mockImplementation(async () => ({
      ok: false,
      status: 401,
      json: async () => ({}),
    }) as Response);

    render(<AccountChip onOpenSettings={vi.fn()} />);
    await waitFor(() => {
      expect(screen.getByText("Alex Founder")).toBeInTheDocument();
      expect(screen.getByText("Connecté")).toBeInTheDocument();
    });
    expect(screen.queryByText("Non connecté")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Menu du profil utilisateur" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Menu du profil utilisateur" }));
    expect(screen.getByText("founder@idealy.run")).toBeInTheDocument();
  });
});
