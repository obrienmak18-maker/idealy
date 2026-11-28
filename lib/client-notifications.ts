export type IdealyNotificationPreferences = {
  desktop: boolean;
};

export const DEFAULT_NOTIFICATION_PREFERENCES: IdealyNotificationPreferences = {
  desktop: false,
};

const STORAGE_KEY = "idealy-notification-preferences";

export function readIdealyNotificationPreferences(): IdealyNotificationPreferences {
  if (typeof window === "undefined") return DEFAULT_NOTIFICATION_PREFERENCES;

  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
    if (!saved || typeof saved !== "object") return DEFAULT_NOTIFICATION_PREFERENCES;
    const value = saved as Record<string, unknown>;
    return { desktop: value.desktop === true };
  } catch {
    return DEFAULT_NOTIFICATION_PREFERENCES;
  }
}

export function writeIdealyNotificationPreferences(
  preferences: IdealyNotificationPreferences
) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
}

export function sendIdealyDesktopNotification(title: string, body: string) {
  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    Notification.permission !== "granted" ||
    !readIdealyNotificationPreferences().desktop
  ) {
    return;
  }

  try {
    new Notification(title, { body, icon: "/icon.svg", tag: "idealy-update" });
  } catch {
    // Browser notifications can be unavailable in embedded or private contexts.
  }
}
