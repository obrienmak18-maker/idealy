import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { writeIdealyNotificationPreferences } from "../../../lib/client-notifications";

const appState = vi.hoisted(() => ({
  artifacts: [] as Array<{ id: string; title: string }>,
  generationStatus: "idle",
}));

vi.mock("../context/AppContext", () => ({
  useApp: () => appState,
}));

vi.mock("../services/i18n", () => ({
  useTranslation: () => ({
    ti: (key: string, vars: Record<string, string>) =>
      `${key}:${vars.title ?? ""}`,
  }),
}));

import { NotificationBanner } from "../components/studio/notification-banner";

describe("NotificationBanner", () => {
  const created: Array<{ body?: string }> = [];
  const requestPermission = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    appState.generationStatus = "idle";
    appState.artifacts = [];
    created.length = 0;
    requestPermission.mockReset().mockResolvedValue("granted");
    MockNotification.permission = "granted";
    Object.defineProperty(window, "Notification", {
      configurable: true,
      value: MockNotification,
      writable: true,
    });
  });

  class MockNotification {
    static permission: NotificationPermission = "granted";
    static requestPermission = requestPermission;
    onclick: (() => void) | null = null;
    close = vi.fn();

    constructor(_title: string, options?: NotificationOptions) {
      created.push({ body: options?.body });
    }
  }

  it("never prompts uninvited and only sends a desktop notification when opted in", () => {
    const view = render(<NotificationBanner />);
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
    expect(requestPermission).not.toHaveBeenCalled();

    // Without desktop opt-in, completing a deliverable stays silent.
    appState.generationStatus = "receiving";
    appState.artifacts = [{ id: "a1", title: "index.html" }];
    view.rerender(<NotificationBanner />);
    appState.generationStatus = "completed";
    view.rerender(<NotificationBanner />);
    expect(created).toHaveLength(0);

    // When desktop notifications are explicitly enabled in Settings, notify once.
    writeIdealyNotificationPreferences({
      credit: true,
      desktop: true,
      squad: true,
    });
    appState.generationStatus = "sending";
    view.rerender(<NotificationBanner />);
    appState.artifacts = [
      { id: "a1", title: "index.html" },
      { id: "a2", title: "App.tsx" },
    ];
    appState.generationStatus = "completed";
    view.rerender(<NotificationBanner />);
    expect(created).toEqual([{ body: "notification.buildComplete:App.tsx" }]);
  });
});
