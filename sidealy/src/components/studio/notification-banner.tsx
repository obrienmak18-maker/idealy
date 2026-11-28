import type React from "react";
import { useEffect, useRef } from "react";
import { useApp } from "../../context/AppContext";
import { useTranslation } from "../../services/i18n";

const BUILD_NOTIFICATION_PREFERENCE = "idealy_build_notifications_enabled";

export const NotificationBanner: React.FC = () => {
  const { generationStatus, artifacts } = useApp();
  const { ti } = useTranslation();
  const previousStatusRef = useRef(generationStatus);
  const previousArtifactIdsRef = useRef(new Set(artifacts.map((artifact) => artifact.id)));
  const pendingArtifactTitleRef = useRef<string | null>(null);

  useEffect(() => {
    const previousStatus = previousStatusRef.current;
    const wasGenerating = previousStatus === "sending" || previousStatus === "receiving";
    const isGenerating = generationStatus === "sending" || generationStatus === "receiving";
    const newArtifacts = artifacts.filter(
      (artifact) => !previousArtifactIdsRef.current.has(artifact.id),
    );

    if (isGenerating && newArtifacts.length > 0) {
      pendingArtifactTitleRef.current = newArtifacts[newArtifacts.length - 1].title;
    }

    if (wasGenerating && generationStatus === "idle") {
      const completedTitle =
        pendingArtifactTitleRef.current ?? newArtifacts[newArtifacts.length - 1]?.title;
      const notificationsEnabled =
        typeof window !== "undefined" &&
        window.localStorage.getItem(BUILD_NOTIFICATION_PREFERENCE) === "true";

      if (
        completedTitle &&
        notificationsEnabled &&
        "Notification" in window &&
        Notification.permission === "granted"
      ) {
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
      }
      pendingArtifactTitleRef.current = null;
    }

    previousStatusRef.current = generationStatus;
    previousArtifactIdsRef.current = new Set(artifacts.map((artifact) => artifact.id));
  }, [artifacts, generationStatus, ti]);

  return null;
};
