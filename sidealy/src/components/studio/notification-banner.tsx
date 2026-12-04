import type React from "react";
import { useEffect, useRef } from "react";
import { readIdealyNotificationPreferences } from "../../../../lib/client-notifications";
import { useApp } from "../../context/AppContext";
import { useTranslation } from "../../services/i18n";

export const NotificationBanner: React.FC = () => {
  const { generationStatus, artifacts } = useApp();
  const { ti } = useTranslation();
  const previousStatusRef = useRef(generationStatus);
  const previousArtifactIdsRef = useRef(
    new Set(artifacts.map((artifact) => artifact.id))
  );
  const pendingArtifactTitleRef = useRef<string | null>(null);
  const notificationSentRef = useRef(false);

  useEffect(() => {
    const previousStatus = previousStatusRef.current;
    const wasGenerating =
      previousStatus === "sending" || previousStatus === "receiving";
    const isGenerating =
      generationStatus === "sending" || generationStatus === "receiving";
    const newArtifacts = artifacts.filter(
      (artifact) => !previousArtifactIdsRef.current.has(artifact.id)
    );

    if (generationStatus === "sending" && previousStatus !== "sending") {
      pendingArtifactTitleRef.current = null;
      notificationSentRef.current = false;
    }

    // A file may arrive on the same render as completion or just after it.
    // Keep its title until the completion notification has been considered.
    if (
      (isGenerating || generationStatus === "completed") &&
      newArtifacts.length > 0
    ) {
      pendingArtifactTitleRef.current =
        newArtifacts[newArtifacts.length - 1].title;
    }

    if (wasGenerating && generationStatus === "error") {
      pendingArtifactTitleRef.current = null;
    }

    if (generationStatus === "completed" && !notificationSentRef.current) {
      const completedTitle =
        pendingArtifactTitleRef.current ??
        newArtifacts[newArtifacts.length - 1]?.title;

      if (completedTitle) {
        notificationSentRef.current = true;
        const notificationsEnabled =
          typeof window !== "undefined" &&
          readIdealyNotificationPreferences().desktop;

        if (
          notificationsEnabled &&
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          try {
            const notification = new Notification("Idealy", {
              body: ti("notification.buildComplete", { title: completedTitle }),
              icon: "/favicon.ico",
              tag: `idealy-build-${completedTitle.slice(0, 80)}`,
            });
            notification.onclick = () => {
              window.focus();
              window.location.assign("/studio");
              notification.close();
            };
          } catch {
            // Browser notifications can be unavailable in embedded or private contexts.
          }
        }
        pendingArtifactTitleRef.current = null;
      }
    }

    if (
      generationStatus === "idle" ||
      generationStatus === "aborted" ||
      generationStatus === "error"
    ) {
      pendingArtifactTitleRef.current = null;
    }

    previousStatusRef.current = generationStatus;
    previousArtifactIdsRef.current = new Set(
      artifacts.map((artifact) => artifact.id)
    );
  }, [artifacts, generationStatus, ti]);

  return null;
};
