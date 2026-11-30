import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const appState = vi.hoisted(() => ({ generationStatus: "idle" }));

vi.mock("../context/AppContext", () => ({
  useApp: () => appState,
}));

vi.mock("../services/i18n", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import { NotificationBanner } from "../components/studio/notification-banner";

describe("NotificationBanner", () => {
  const created: Array<{ body?: string }> = [];
  const requestPermission = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    appState.generationStatus = "idle";
    created.length = 0;
    requestPermission.mockReset().mockImplementation(async () => {
      MockNotification.permission = "granted";
      return "granted";
    });
    Object.defineProperty(window, "Notification", {
      configurable: true,
      value: MockNotification,
      writable: true,
    });
  });

  class MockNotification {
    static permission: NotificationPermission = "default";
    static requestPermission = requestPermission;

    constructor(_title: string, options?: NotificationOptions) {
      created.push({ body: options?.body });
    }
  }

  it("asks once when generation starts and notifies once when it finishes", async () => {
    const view = render(<NotificationBanner isBuilding={false} />);
    expect(screen.queryByRole("region")).not.toBeInTheDocument();

    appState.generationStatus = "receiving";
    view.rerender(<NotificationBanner isBuilding />);
    fireEvent.click(
      await screen.findByRole("button", { name: "notification.bannerEnable" })
    );
    await waitFor(() => expect(requestPermission).toHaveBeenCalledTimes(1));
    expect(created).toHaveLength(0);

    appState.generationStatus = "completed";
    view.rerender(<NotificationBanner isBuilding={false} />);
    expect(created).toEqual([{ body: "notification.buildComplete" }]);
    expect(screen.queryByRole("region")).not.toBeInTheDocument();

    appState.generationStatus = "sending";
    view.rerender(<NotificationBanner isBuilding />);
    expect(
      screen.queryByRole("button", { name: "notification.bannerEnable" })
    ).not.toBeInTheDocument();
  });
});
