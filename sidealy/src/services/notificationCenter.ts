import { useEffect, useState } from "react";
import type { Artifact, Message } from "../types";

const READ_STORAGE_KEY = "idealy.notification-center.read.v1";
const UPDATED_EVENT = "idealy:notifications-updated";

export type NotificationKind =
  | "deliverable"
  | "mission-ready"
  | "mission-attention";

export interface NotificationEntry {
  artifactId?: string;
  conversationId: string;
  createdAt: number;
  id: string;
  kind: NotificationKind;
}

function readIds(): Set<string> {
  if (typeof window === "undefined") {
    return new Set();
  }
  try {
    const raw: unknown = JSON.parse(
      window.localStorage.getItem(READ_STORAGE_KEY) ?? "[]"
    );
    return new Set(
      Array.isArray(raw)
        ? raw.filter((value): value is string => typeof value === "string")
        : []
    );
  } catch {
    return new Set();
  }
}

function writeIds(ids: Set<string>): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(
      READ_STORAGE_KEY,
      JSON.stringify([...ids].slice(-250))
    );
    window.dispatchEvent(new Event(UPDATED_EVENT));
  } catch {
    /* Browser storage is optional. */
  }
}

export function buildNotificationEntries(
  messages: Message[],
  artifacts: Artifact[]
): NotificationEntry[] {
  // Group build deliverables by conversation so a 35-file app does not spam
  // 35+ separate deliverable notifications.
  const deliverableByConversation = new Map<string, NotificationEntry>();
  for (const artifact of artifacts) {
    if (!Number.isFinite(artifact.createdAt) || !artifact.conversationId) {
      continue;
    }
    const existing = deliverableByConversation.get(artifact.conversationId);
    if (!existing || artifact.createdAt >= existing.createdAt) {
      deliverableByConversation.set(artifact.conversationId, {
        artifactId: artifact.id,
        conversationId: artifact.conversationId,
        createdAt: artifact.createdAt,
        id: `deliverable-bundle:${artifact.conversationId}`,
        kind: "deliverable",
      });
    }
  }
  const entries: NotificationEntry[] = [...deliverableByConversation.values()];

  for (const message of messages) {
    if (message.role !== "assistant" || !message.mission) {
      continue;
    }
    if (message.mission.status === "ready") {
      entries.push({
        conversationId: message.conversationId,
        createdAt: message.createdAt,
        id: `mission:${message.mission.id}:ready`,
        kind: "mission-ready",
      });
    } else if (message.mission.status === "needs-fix") {
      entries.push({
        conversationId: message.conversationId,
        createdAt: message.createdAt,
        id: `mission:${message.mission.id}:attention`,
        kind: "mission-attention",
      });
    }
  }

  return entries
    .filter((entry) => Number.isFinite(entry.createdAt) && entry.conversationId)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 40);
}

export function isNotificationRead(id: string): boolean {
  return readIds().has(id);
}

export function markNotificationRead(id: string): void {
  const ids = readIds();
  ids.add(id);
  writeIds(ids);
}

export function markNotificationsRead(values: string[]): void {
  if (!values.length) {
    return;
  }
  const ids = readIds();
  for (const value of values) {
    ids.add(value);
  }
  writeIds(ids);
}

export function getUnreadNotificationCount(
  messages: Message[],
  artifacts: Artifact[]
): number {
  const read = readIds();
  return buildNotificationEntries(messages, artifacts).filter(
    (entry) => !read.has(entry.id)
  ).length;
}

export function useUnreadNotificationCount(
  messages: Message[],
  artifacts: Artifact[]
): number {
  const [count, setCount] = useState(0);

  useEffect(() => {
    const refresh = () =>
      setCount(getUnreadNotificationCount(messages, artifacts));
    refresh();
    window.addEventListener(UPDATED_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(UPDATED_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [messages, artifacts]);

  return count;
}
