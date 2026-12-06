import type React from "react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useFirestoreProjectSync } from "../hooks/useFirestoreSync";
import { refreshPower } from "../components/credits/CreditsPill";
import { buildRunForMessage } from "../services/agentRegistry";
import { AssistantRemoteService } from "../services/assistantRemote";
import { BackendHistoryService } from "../services/backendHistory";
import { getConversationArtifactId } from "../services/conversationArtifacts";
import { authenticatedFetch } from "../services/firebase";
import { StorageService } from "../services/storage";
import type {
  Artifact,
  AssistantToolActivity,
  Attachment,
  Conversation,
  GenerationStatus,
  IntentionMode,
  Message,
  MissionBuildVerification,
  MissionFileActivity,
  MissionRun,
  MissionWorkspaceFile,
  Space,
  SubAgentProgress,
  Theme,
} from "../types";

interface ConfirmModalData {
  confirmLabel?: string;
  isDestructive?: boolean;
  isOpen: boolean;
  message: string;
  onConfirm: () => void;
  title: string;
}

export type IdealyWay = "ninja" | "mage" | "hunter" | "professional";

interface AppContextValue {
  activeArtifact: Artifact | undefined;
  activeConversation: Conversation | undefined;
  activeMessages: Message[];
  activePage: AppPage;
  activeSpace: Space | undefined;
  appendVoiceTranscripts: (
    entries: Array<{ text: string; isUser: boolean }>
  ) => void;

  artifacts: Artifact[];
  closeArtifact: () => void;
  closeConfirmModal: () => void;

  confirmModal: ConfirmModalData | null;

  conversations: Conversation[];
  conversationsHasMore: boolean;
  createConversation: (spaceId?: string, title?: string) => string;
  createSpace: (
    name: string,
    description: string,
    instructions: string
  ) => void;

  deepThink: boolean;
  deleteConversation: (id: string) => void;
  deleteSpace: (id: string) => void;

  draft: string;
  exportConversation: (id: string) => void;

  generationStatus: GenerationStatus;

  // Modals & Navigation
  isCommandPaletteOpen: boolean;
  isLoadingActiveMessages: boolean;
  isLoadingConversations: boolean;
  isMobileDrawerOpen: boolean;
  isSettingsOpen: boolean;
  isSpaceModalOpen: boolean;
  language: "fr" | "en" | "es";
  loadMoreConversations: () => Promise<void>;

  messages: Message[];

  mode: IntentionMode;
  openArtifact: (id: string) => void;
  openConfirmModal: (data: Omit<ConfirmModalData, "isOpen">) => void;
  remainingWayChanges: number;
  renameConversation: (id: string, newTitle: string) => void;
  sendMessage: (
    content: string,
    attachments?: Attachment[],
    options?: {
      deepThink?: boolean;
      webSearch?: boolean;
      agents?: string[];
      connectors?: string[];
      replaceMessageId?: string;
    }
  ) => Promise<void>;
  setActiveConversationId: (id: string) => void;
  setActivePage: (page: AppPage) => void;
  setActiveSpaceId: (id: string) => void;
  setDeepThink: (deepThink: boolean) => void;
  setDraft: (text: string) => void;
  setIsCommandPaletteOpen: (open: boolean) => void;
  setIsMobileDrawerOpen: (open: boolean) => void;
  setIsSettingsOpen: (open: boolean) => void;
  setIsSpaceModalOpen: (open: boolean) => void;
  setLanguage: (lang: "fr" | "en" | "es") => void;
  setMode: (mode: IntentionMode) => void;
  setTheme: (theme: Theme) => void;
  setUserWay: (way: IdealyWay) => {
    success: boolean;
    error?: string;
  };
  setWebSearch: (webSearch: boolean) => void;

  spaces: Space[];
  startMission: (
    missionId: string,
    assistantMessageId: string
  ) => Promise<void>;
  stopGeneration: () => void;
  theme: Theme;
  toggleArchiveConversation: (id: string) => void;
  togglePinConversation: (id: string) => void;
  updateArtifactContent: (
    conversationId: string,
    path: string,
    content: string
  ) => void;
  updateMissionFile: (
    conversationId: string,
    missionId: string,
    file: MissionWorkspaceFile
  ) => void;
  updateSpace: (id: string, updates: Partial<Space>) => void;
  userWay: IdealyWay | null;
  webSearch: boolean;
}

export const AppContext = createContext<AppContextValue | null>(null);

export type AppPage =
  | "chat"
  | "connectors"
  | "library"
  | "notifications"
  | "agents"
  | "settings"
  | "welcome"
  | "about"
  | "docs"
  | "support"
  | "pricing"
  | "plugins"
  | "privacy"
  | "terms"
  | "eula"
  | "login"
  | "register"
  | "onboarding"
  | "authAction";

const pagePaths: Record<AppPage, string> = {
  about: "/about",
  agents: "/studio/agents",
  authAction: "/auth/action",
  chat: "/studio",
  connectors: "/studio/connectors",
  docs: "/docs",
  eula: "/eula",
  library: "/studio/library",
  login: "/login",
  notifications: "/studio/notifications",
  onboarding: "/onboarding",
  plugins: "/studio/connectors",
  pricing: "/pricing",
  privacy: "/privacy",
  register: "/register",
  settings: "/studio/settings",
  support: "/support",
  terms: "/terms",
  welcome: "/welcome",
};

function pageFromPath(pathname: string): AppPage {
  const path = pathname.replace(/\/$/, "") || "/";
  if (path === "/register") {
    return "register";
  }
  const routeAliases: Partial<Record<string, AppPage>> = {
    "/agents": "agents",
    "/auth/action": "authAction",
    "/library": "library",
    "/notifications": "notifications",
    "/settings": "settings",
  };
  const alias = routeAliases[path];
  if (alias) {
    return alias;
  }
  const match = (Object.entries(pagePaths) as [AppPage, string][]).find(
    ([, route]) => route === path
  );
  if (match) {
    return match[0];
  }
  if (path === "/studio/settings" || path.startsWith("/studio/settings/")) {
    return "settings";
  }
  if (path === "/studio/agents" || path.startsWith("/studio/agents/")) {
    return "agents";
  }
  if (path === "/studio/library" || path.startsWith("/studio/library/")) {
    return "library";
  }
  if (path === "/studio/plugins" || path === "/studio/connectors") {
    return "connectors";
  }
  if (path.startsWith("/docs/")) {
    return "docs";
  }
  if (path === "/" && typeof window !== "undefined") {
    const hasSession =
      window.localStorage.getItem("idealy_session") ||
      window.localStorage.getItem("idealy_user_profile") ||
      window.localStorage.getItem("idealy_profile");
    if (!hasSession) {
      return "welcome";
    }
  }
  return match?.[0] ?? "chat";
}

function conversationTitleFromPrompt(
  content: string,
  attachments: Attachment[] = []
): string {
  const normalized = content.replace(/\s+/g, " ").trim();
  if (!normalized && attachments.length) {
    const firstName = attachments[0]?.name?.trim();
    return firstName ? `${firstName}` : "Shared files";
  }

  const concise = normalized
    .replace(
      /^(?:help\s+me(?:\s+to)?|please|could\s+you|can\s+you|aide[z]?-moi\s+(?:à|de)|je\s+(?:voudrais|veux|souhaite)|ayúdame\s+a|por\s+favor)\s+/i,
      ""
    )
    .replace(/^[@/#]\w+\s*/g, "")
    .replace(/[\s:;,.!?]+$/u, "")
    .replace(
      /\s+(?:pour|avec|de|du|des|à|au|sur|dans|et|for|with|of|to|in|on|and|para|con|en|y)$/iu,
      ""
    )
    .trim();
  const title = concise || normalized || "New chat";
  const points = Array.from(title);
  if (points.length <= 44) {
    const s = points.join("");
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  const preview = points.slice(0, 44).join("");
  const wordBoundary = preview.lastIndexOf(" ");
  const shortened = preview
    .slice(0, wordBoundary > 26 ? wordBoundary : 44)
    .trim();
  return `${shortened.charAt(0).toUpperCase()}${shortened.slice(1)}…`;
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [activePage, setActivePageState] = useState<AppPage>(() =>
    typeof window === "undefined"
      ? "chat"
      : pageFromPath(window.location.pathname)
  );
  // Theme state
  const [theme, setThemeState] = useState<Theme>(() =>
    StorageService.loadTheme()
  );

  // Data states
  const [spaces, setSpaces] = useState<Space[]>(() =>
    StorageService.loadSpaces()
  );
  const [activeSpaceId, setActiveSpaceIdState] = useState<string>(() =>
    StorageService.loadActiveSpaceId()
  );

  const [conversations, setConversations] = useState<Conversation[]>(() =>
    StorageService.loadConversations()
  );
  const [activeConversationId, setActiveConversationIdState] = useState<string>(
    () => StorageService.loadActiveConversationId()
  );

  const [messages, setMessages] = useState<Message[]>(() =>
    StorageService.loadMessages()
  );
  const [artifacts, setArtifacts] = useState<Artifact[]>(() =>
    StorageService.loadArtifacts()
  );

  const [activeArtifactId, setActiveArtifactId] = useState<string | null>(() =>
    getConversationArtifactId(
      StorageService.loadArtifacts(),
      StorageService.loadActiveConversationId()
    )
  );
  const [generationStatus, setGenerationStatus] =
    useState<GenerationStatus>("idle");
  const [deepThink, setDeepThink] = useState<boolean>(true);
  const [webSearch, setWebSearch] = useState<boolean>(false);

  // Way and Language state
  const [userWay, setUserWayState] = useState<IdealyWay | null>(null);

  const [language, setLanguageState] = useState<"fr" | "en" | "es">(() => {
    if (typeof window === "undefined") {
      return "en";
    }
    const urlLang = new URLSearchParams(window.location.search).get("lang");
    if (urlLang === "fr" || urlLang === "en" || urlLang === "es") {
      try {
        window.localStorage.setItem("idealy_language", urlLang);
      } catch {}
      return urlLang;
    }
    const cookieMatch = document.cookie.match(
      /(?:^|;\s*)(?:NEXT_LOCALE|idealy_language|idealy_lang)=([^;]+)/
    );
    const cookieLang = cookieMatch ? decodeURIComponent(cookieMatch[1]) : null;
    if (cookieLang === "fr" || cookieLang === "en" || cookieLang === "es") {
      try {
        window.localStorage.setItem("idealy_language", cookieLang);
      } catch {}
      return cookieLang;
    }
    const stored = window.localStorage.getItem("idealy_language");
    return stored === "fr" || stored === "en" || stored === "es"
      ? stored
      : "en";
  });

  const [remainingWayChanges, setRemainingWayChanges] = useState<number>(() => {
    if (typeof window === "undefined") {
      return 2;
    }
    try {
      const historyRaw = window.localStorage.getItem(
        "idealy_way_changes_history"
      );
      const history: number[] = historyRaw ? JSON.parse(historyRaw) : [];
      const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const recent = history.filter(
        (t) => typeof t === "number" && t > thirtyDaysAgo
      );
      return Math.max(0, 2 - recent.length);
    } catch {
      return 2;
    }
  });

  const setUserWay = useCallback((nextWay: IdealyWay) => {
    try {
      const historyRaw = window.localStorage.getItem(
        "idealy_way_changes_history"
      );
      const history: number[] = historyRaw ? JSON.parse(historyRaw) : [];
      const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const recent = history.filter(
        (t) => typeof t === "number" && t > thirtyDaysAgo
      );

      if (recent.length >= 2) {
        return {
          error: "Limite atteinte : 2 changements de voie maximum par mois.",
          success: false,
        };
      }

      const now = Date.now();
      const updatedHistory = [...recent, now];
      window.localStorage.setItem(
        "idealy_way_changes_history",
        JSON.stringify(updatedHistory)
      );
      document.cookie = `idealy_user_way=${nextWay}; path=/; max-age=31536000; SameSite=Lax`;
      setUserWayState(nextWay);
      setRemainingWayChanges(Math.max(0, 2 - updatedHistory.length));
      return { success: true };
    } catch {
      document.cookie = `idealy_user_way=${nextWay}; path=/; max-age=31536000; SameSite=Lax`;
      setUserWayState(nextWay);
      return { success: true };
    }
  }, []);

  const setLanguage = useCallback((nextLang: "fr" | "en" | "es") => {
    window.localStorage.setItem("idealy_language", nextLang);
    document.cookie = `NEXT_LOCALE=${nextLang}; path=/; max-age=31536000; SameSite=Lax`;
    document.cookie = `idealy_lang=${nextLang}; path=/; max-age=31536000; SameSite=Lax`;
    setLanguageState(nextLang);
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  // Synchronize authenticated user profile preferences (way and preferredLanguage) from authoritative backend
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const response = await authenticatedFetch(
          "/api/idealy/profile/preferences",
          {
            cache: "no-store",
            credentials: "same-origin",
          }
        );
        if (!response.ok || cancelled) {
          return;
        }
        const profile = (await response.json()) as {
          preferredLanguage?: "fr" | "en" | "es";
          way?: IdealyWay | null;
        };
        if (cancelled) {
          return;
        }
        if (
          profile.preferredLanguage &&
          (profile.preferredLanguage === "fr" ||
            profile.preferredLanguage === "en" ||
            profile.preferredLanguage === "es")
        ) {
          const savedLanguage = window.localStorage.getItem("idealy_language");
          const hasLocalLanguage =
            savedLanguage === "fr" ||
            savedLanguage === "en" ||
            savedLanguage === "es";
          if (!hasLocalLanguage) {
            setLanguageState(profile.preferredLanguage);
            try {
              window.localStorage.setItem(
                "idealy_language",
                profile.preferredLanguage
              );
              document.cookie = `NEXT_LOCALE=${profile.preferredLanguage}; path=/; max-age=31536000; SameSite=Lax`;
              document.cookie = `idealy_lang=${profile.preferredLanguage}; path=/; max-age=31536000; SameSite=Lax`;
            } catch {}
          }
        }
        if (
          profile.way === "ninja" ||
          profile.way === "mage" ||
          profile.way === "hunter" ||
          profile.way === "professional"
        ) {
          setUserWayState(profile.way);
        } else {
          setUserWayState(null);
        }
      } catch {
        // Unauthenticated or offline fallback
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activePage]);

  // Firestore Project Sync
  const { project: syncedProject } =
    useFirestoreProjectSync(activeConversationId);
  useEffect(() => {
    if (!syncedProject?.files?.length || !activeConversationId) {
      return;
    }
    const firstCodeFile = syncedProject.files.find((f) => f.content);
    if (!firstCodeFile?.content) {
      return;
    }
    const hasExisting = artifacts.some(
      (a) => a.conversationId === activeConversationId
    );
    if (!hasExisting) {
      const syncedArtifact: Artifact = {
        content: firstCodeFile.content,
        conversationId: activeConversationId,
        createdAt: Date.now(),
        id: crypto.randomUUID(),
        title: syncedProject.title || "Projet Idealy",
        type: "code",
      };
      setArtifacts((prev) => [syncedArtifact, ...prev]);
    }
  }, [syncedProject, activeConversationId, artifacts]);

  // Modals state
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSpaceModalOpen, setIsSpaceModalOpen] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [confirmModal, setConfirmModal] = useState<ConfirmModalData | null>(
    null
  );

  // Controller for stream interruption
  const abortControllerRef = useRef<AbortController | null>(null);
  const missionStartsRef = useRef<Set<string>>(new Set());
  const historyLoadsRef = useRef<Set<string>>(new Set());
  const remoteConversationIdsRef = useRef<Set<string>>(new Set());
  const [historyReady, setHistoryReady] = useState(false);
  const [historyCursor, setHistoryCursor] = useState<string | null>(null);
  const [conversationsHasMore, setConversationsHasMore] = useState(false);
  const [isLoadingConversations, setIsLoadingConversations] = useState(false);
  const [isLoadingActiveMessages, setIsLoadingActiveMessages] = useState(false);

  // Active items resolution
  const activeSpace = spaces.find((s) => s.id === activeSpaceId) || spaces[0];
  const activeConversation =
    conversations.find((c) => c.id === activeConversationId) ||
    conversations[0];
  const activeMessages = messages.filter(
    (m) => m.conversationId === activeConversation?.id
  );
  // An artifact belongs to exactly one conversation. Never render a stale
  // sidecar from a different conversation while navigation is updating.
  const activeArtifact = artifacts.find(
    (artifact) =>
      artifact.id === activeArtifactId &&
      artifact.conversationId === activeConversation?.id
  );

  // Draft and mode are bound to activeConversation
  const draft = activeConversation?.draft || "";
  const mode = activeConversation?.selectedMode || "chat";

  // Theme application
  useEffect(() => {
    const root = document.documentElement;
    const isDark =
      theme === "dark" ||
      (theme === "system" &&
        window.matchMedia &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);

    if (isDark) {
      root.classList.add("dark");
      document.body.setAttribute("data-ds-dark-theme", "");
    } else {
      root.classList.remove("dark");
      document.body.removeAttribute("data-ds-dark-theme");
    }
  }, [theme]);

  useEffect(() => {
    const syncRoute = () =>
      setActivePageState(pageFromPath(window.location.pathname));
    window.addEventListener("popstate", syncRoute);
    return () => window.removeEventListener("popstate", syncRoute);
  }, []);

  const setActivePage = useCallback((page: AppPage) => {
    setIsMobileDrawerOpen(false);

    // Authentication and welcome boundaries must load without the Studio's
    // cross-origin isolation headers, so Google OAuth popups can communicate.
    if (page === "welcome" || page === "login" || page === "authAction") {
      setActivePageState(page);
      const destination = pagePaths[page];
      if (window.location.pathname !== destination) {
        try {
          window.location.assign(destination);
        } catch {
          // jsdom or non-browser fallback
        }
      }
      return;
    }

    // Re-entering Studio from the auth shell must load the document again so
    // WebContainer receives the isolation headers configured for /studio.
    if (page === "chat" && window.location.pathname === pagePaths.login) {
      setActivePageState(page);
      try {
        window.location.assign(pagePaths.chat);
      } catch {
        // jsdom or non-browser fallback
      }
      return;
    }

    setActivePageState(page);
    const nextPath = pagePaths[page];
    if (window.location.pathname !== nextPath) {
      window.history.pushState(null, "", nextPath);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    BackendHistoryService.listAndImport()
      .then((page) => {
        if (cancelled) {
          return;
        }
        setHistoryCursor(page.cursor);
        setConversationsHasMore(page.hasMore);
        if (page.conversations.length) {
          for (const conversation of page.conversations) {
            remoteConversationIdsRef.current.add(conversation.id);
          }
          setConversations((current) => {
            const currentIds = new Set(
              current.map((conversation) => conversation.id)
            );
            const next = [
              ...page.conversations.filter(
                (conversation) => !currentIds.has(conversation.id)
              ),
              ...current,
            ];
            StorageService.saveConversations(next);
            return next;
          });
        }
      })
      .catch((error) => {
        console.warn("Backend history sync failed", error);
      })
      .finally(() => {
        if (!cancelled) {
          setHistoryReady(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadMoreConversations = async () => {
    if (!historyCursor || !conversationsHasMore || isLoadingConversations) {
      return;
    }
    setIsLoadingConversations(true);
    try {
      const page = await BackendHistoryService.listAndImport(historyCursor);
      setHistoryCursor(page.cursor);
      setConversationsHasMore(page.hasMore);
      if (page.conversations.length) {
        for (const conversation of page.conversations) {
          remoteConversationIdsRef.current.add(conversation.id);
        }
        setConversations((current) => {
          const currentIds = new Set(
            current.map((conversation) => conversation.id)
          );
          const next = [
            ...current,
            ...page.conversations.filter(
              (conversation) => !currentIds.has(conversation.id)
            ),
          ];
          StorageService.saveConversations(next);
          return next;
        });
      }
    } catch (error) {
      console.warn("Loading more conversations failed", error);
    } finally {
      setIsLoadingConversations(false);
    }
  };

  useEffect(() => {
    if (
      !historyReady ||
      !activeConversation?.id ||
      historyLoadsRef.current.has(activeConversation.id)
    ) {
      setIsLoadingActiveMessages(false);
      return;
    }
    historyLoadsRef.current.add(activeConversation.id);
    const hasLocalForConv = messages.some(
      (message) => message.conversationId === activeConversation.id
    );
    const isRemoteConversation = remoteConversationIdsRef.current.has(
      activeConversation.id
    );
    if (isRemoteConversation && !hasLocalForConv) {
      setIsLoadingActiveMessages(true);
    }
    let cancelled = false;
    BackendHistoryService.loadMessages(activeConversation.id)
      .then((remoteMessages) => {
        if (cancelled) {
          historyLoadsRef.current.delete(activeConversation.id);
          return;
        }
        if (!remoteMessages?.length) {
          return;
        }
        setMessages((current) => {
          const local = current.filter(
            (message) => message.conversationId === activeConversation.id
          );
          const matchedLocalIds = new Set<string>();
          const mergedRemote = remoteMessages.map((remote) => {
            const match = local.find(
              (candidate) =>
                !matchedLocalIds.has(candidate.id) &&
                candidate.role === remote.role &&
                candidate.content === remote.content &&
                Math.abs(candidate.createdAt - remote.createdAt) < 5 * 60_000
            );
            if (!match) {
              return remote;
            }
            matchedLocalIds.add(match.id);
            return {
              ...remote,
              ...match,
              attachments: remote.attachments?.length
                ? remote.attachments
                : match.attachments,
              content: remote.content,
              conversationId: remote.conversationId,
              createdAt: remote.createdAt,
            };
          });
          const merged = [
            ...mergedRemote,
            ...local.filter((message) => !matchedLocalIds.has(message.id)),
          ].sort((left, right) => left.createdAt - right.createdAt);
          const next = [
            ...current.filter(
              (message) => message.conversationId !== activeConversation.id
            ),
            ...merged,
          ];
          StorageService.saveMessages(next);
          return next;
        });
      })
      .catch((error) => {
        historyLoadsRef.current.delete(activeConversation.id);
        console.warn("Conversation history sync failed", error);
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoadingActiveMessages(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeConversation?.id, historyReady]);

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme);
    StorageService.saveTheme(newTheme);
  };

  const setActiveSpaceId = (spaceId: string) => {
    setActiveSpaceIdState(spaceId);
    StorageService.saveActiveSpaceId(spaceId);
  };

  const setActiveConversationId = (convId: string) => {
    // Restore only a deliverable owned by the destination conversation.
    // New conversations therefore start with an empty workbench.
    setActiveArtifactId(getConversationArtifactId(artifacts, convId));
    setActiveConversationIdState(convId);
    StorageService.saveActiveConversationId(convId);
    setIsMobileDrawerOpen(false);
    setActivePage("chat");
  };

  // Draft handling with instant persistence
  const setDraft = useCallback(
    (text: string) => {
      if (!activeConversation) {
        return;
      }
      setConversations((prev) => {
        const updated = prev.map((c) =>
          c.id === activeConversation.id ? { ...c, draft: text } : c
        );
        StorageService.saveConversations(updated);
        return updated;
      });
    },
    [activeConversation]
  );

  // Mode handling
  const setMode = useCallback(
    (newMode: IntentionMode) => {
      if (!activeConversation) {
        return;
      }
      setConversations((prev) => {
        const updated = prev.map((c) =>
          c.id === activeConversation.id ? { ...c, selectedMode: newMode } : c
        );
        StorageService.saveConversations(updated);
        return updated;
      });
    },
    [activeConversation]
  );

  // Space management
  const createSpace = (
    name: string,
    description: string,
    instructions: string
  ) => {
    const newSpace: Space = {
      createdAt: Date.now(),
      description: description.trim(),
      id: `space-${Date.now()}`,
      instructions: instructions.trim(),
      name: name.trim() || "Nouvel Espace",
    };
    const next = [...spaces, newSpace];
    setSpaces(next);
    StorageService.saveSpaces(next);
    setActiveSpaceId(newSpace.id);
  };

  const updateSpace = (id: string, updates: Partial<Space>) => {
    const next = spaces.map((s) => (s.id === id ? { ...s, ...updates } : s));
    setSpaces(next);
    StorageService.saveSpaces(next);
  };

  const deleteSpace = (id: string) => {
    if (spaces.length <= 1) {
      return; // Keep at least one space
    }
    const next = spaces.filter((s) => s.id !== id);
    setSpaces(next);
    StorageService.saveSpaces(next);
    if (activeSpaceId === id) {
      setActiveSpaceId(next[0].id);
    }
  };

  // Conversation management
  const createConversation = (spaceId?: string, title?: string): string => {
    const targetSpace = spaceId || activeSpaceId || "space-general";
    const activeConversationHasMessages = activeConversation
      ? messages.some(
          (message) => message.conversationId === activeConversation.id
        )
      : false;
    const activeConversationHasArtifacts = activeConversation
      ? artifacts.some(
          (artifact) => artifact.conversationId === activeConversation.id
        )
      : false;
    if (
      !title &&
      activeConversation?.id.startsWith("conv-") &&
      activeConversation.spaceId === targetSpace &&
      !activeConversation.isArchived &&
      !activeConversation.draft?.trim() &&
      !activeConversationHasMessages &&
      !activeConversationHasArtifacts
    ) {
      setActiveConversationId(activeConversation.id);
      return activeConversation.id;
    }

    const defaultTitle =
      language === "fr"
        ? "Nouvelle discussion"
        : language === "es"
          ? "Nueva conversación"
          : "New chat";
    const newConv: Conversation = {
      createdAt: Date.now(),
      draft: "",
      id: `conv-${crypto.randomUUID()}`,
      isArchived: false,
      isPinned: false,
      selectedMode: "chat",
      spaceId: targetSpace,
      title: title || defaultTitle,
      updatedAt: Date.now(),
    };
    const next = [newConv, ...conversations];
    setConversations(next);
    StorageService.saveConversations(next);
    setActivePage("chat");
    setActiveConversationId(newConv.id);
    return newConv.id;
  };

  const renameConversation = (id: string, newTitle: string) => {
    setConversations((current) => {
      const next = current.map((conversation) =>
        conversation.id === id
          ? { ...conversation, title: newTitle.trim() || conversation.title }
          : conversation
      );
      StorageService.saveConversations(next);
      return next;
    });
  };

  const togglePinConversation = (id: string) => {
    const next = conversations.map((c) =>
      c.id === id ? { ...c, isPinned: !c.isPinned } : c
    );
    setConversations(next);
    StorageService.saveConversations(next);
  };

  const toggleArchiveConversation = (id: string) => {
    const next = conversations.map((c) =>
      c.id === id ? { ...c, isArchived: !c.isArchived } : c
    );
    setConversations(next);
    StorageService.saveConversations(next);
  };

  const deleteConversation = (id: string) => {
    const next = conversations.filter((c) => c.id !== id);
    const filteredMessages = messages.filter((m) => m.conversationId !== id);
    setConversations(next);
    setMessages(filteredMessages);
    StorageService.saveConversations(next);
    StorageService.saveMessages(filteredMessages);

    if (activeConversationId === id) {
      const remaining = next.filter(
        (c) => c.spaceId === activeSpaceId && !c.isArchived
      );
      if (remaining.length > 0) {
        setActiveConversationId(remaining[0].id);
      } else if (next.length > 0) {
        setActiveConversationId(next[0].id);
      } else {
        createConversation(activeSpaceId);
      }
    }
  };

  const exportConversation = (id: string) => {
    const conv = conversations.find((c) => c.id === id);
    if (!conv) {
      return;
    }
    const convMessages = messages.filter((m) => m.conversationId === id);
    const localeTag =
      language === "en" ? "en-US" : language === "es" ? "es-ES" : "fr-FR";
    const exportNotice =
      language === "en"
        ? "Exported from Idealy on"
        : language === "es"
          ? "Exportado desde Idealy el"
          : "Exporté depuis Idealy le";
    const userRole =
      language === "en"
        ? "User"
        : language === "es"
          ? "Usuario"
          : "Utilisateur";
    const assistantRole =
      language === "en"
        ? "Idealy Assistant"
        : language === "es"
          ? "Asistente Idealy"
          : "Assistant Idealy";

    let text = `# ${conv.title}\n*${exportNotice} ${new Date().toLocaleString(localeTag)}*\n\n---\n\n`;
    for (const msg of convMessages) {
      const roleName = msg.role === "user" ? userRole : assistantRole;
      const time = new Date(msg.createdAt).toLocaleTimeString(localeTag, {
        hour: "2-digit",
        minute: "2-digit",
      });
      text += `### ${roleName} (${time}) [Mode: ${msg.mode}]\n\n${msg.content}\n\n---\n\n`;
    }

    const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${conv.title.toLowerCase().replace(/[^a-z0-9_-]/g, "_")}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Open a deliverable in the conversation that owns it, regardless of the
  // currently selected conversation (notifications, Library and mobile drawer).
  const openArtifact = (id: string) => {
    const artifact = artifacts.find((candidate) => candidate.id === id);
    if (!artifact) {
      return;
    }

    setActiveConversationIdState(artifact.conversationId);
    StorageService.saveActiveConversationId(artifact.conversationId);
    setActiveArtifactId(artifact.id);
    setActivePage("chat");
    setIsMobileDrawerOpen(false);
  };

  const updateArtifactContent = useCallback(
    (conversationId: string, path: string, content: string) => {
      const normalizedPath = path.replaceAll("\\", "/").replace(/^\/+/, "");
      setArtifacts((current) => {
        const existing = current.find(
          (artifact) =>
            artifact.conversationId === conversationId &&
            artifact.title.replaceAll("\\", "/").replace(/^\/+/, "") ===
              normalizedPath
        );
        const now = Date.now();
        const nextArtifact: Artifact = existing
          ? { ...existing, content, createdAt: now }
          : {
              content,
              conversationId,
              createdAt: now,
              id: crypto.randomUUID(),
              language: normalizedPath.split(".").pop() ?? "text",
              title: normalizedPath,
              type: "code",
            };
        const next = existing
          ? current.map((artifact) =>
              artifact.id === existing.id ? nextArtifact : artifact
            )
          : [nextArtifact, ...current];
        StorageService.saveArtifacts(next);
        return next;
      });
    },
    []
  );

  const updateMissionFile = useCallback(
    (conversationId: string, missionId: string, file: MissionWorkspaceFile) => {
      const normalizedPath = file.path
        .replaceAll("\\", "/")
        .replace(/^\/+/, "");
      setMessages((current) => {
        let targetIndex = -1;
        for (let index = current.length - 1; index >= 0; index -= 1) {
          const message = current[index];
          if (
            message.conversationId === conversationId &&
            message.mission?.id === missionId
          ) {
            targetIndex = index;
            break;
          }
        }
        if (targetIndex < 0) {
          return current;
        }

        const target = current[targetIndex];
        const missionFiles = target.mission?.files ?? [];
        const existingIndex = missionFiles.findIndex(
          (item) =>
            item.path.replaceAll("\\", "/").replace(/^\/+/, "") ===
            normalizedPath
        );
        const nextFiles = [...missionFiles];
        if (existingIndex >= 0) {
          nextFiles[existingIndex] = file;
        } else {
          nextFiles.push(file);
        }
        const next = current.map((message, index) =>
          index === targetIndex && message.mission
            ? { ...message, mission: { ...message.mission, files: nextFiles } }
            : message
        );
        StorageService.saveMessages(next);
        return next;
      });
    },
    []
  );

  const closeArtifact = () => {
    setActiveArtifactId(null);
  };

  // Send message and generation lifecycle
  const sendMessage = async (
    content: string,
    attachments?: Attachment[],
    sendOpts?: {
      deepThink?: boolean;
      webSearch?: boolean;
      agents?: string[];
      connectors?: string[];
      replaceMessageId?: string;
    }
  ) => {
    if (
      (!content.trim() && !attachments?.length) ||
      !activeConversation ||
      generationStatus === "receiving" ||
      generationStatus === "sending"
    ) {
      return;
    }

    const currentConvId = activeConversation.id;
    const currentMode = activeConversation.selectedMode;
    const currentSpace = activeSpace;
    const useDeepThink = sendOpts?.deepThink ?? deepThink;
    const useWebSearch = sendOpts?.webSearch ?? webSearch;
    const conversationMessages = messages.filter(
      (message) => message.conversationId === currentConvId
    );
    const replaceIndex = sendOpts?.replaceMessageId
      ? conversationMessages.findIndex(
          (message) => message.id === sendOpts.replaceMessageId
        )
      : -1;
    const replacedMessage =
      replaceIndex >= 0 ? conversationMessages[replaceIndex] : undefined;
    const messagesAfterReplacement =
      replaceIndex >= 0 ? conversationMessages.slice(replaceIndex + 1) : [];
    const retainedMessageIds = new Set(
      replaceIndex >= 0
        ? conversationMessages
            .slice(0, replaceIndex)
            .map((message) => message.id)
        : conversationMessages.map((message) => message.id)
    );
    const retainedMessages = replacedMessage
      ? messages.filter(
          (message) =>
            message.conversationId !== currentConvId ||
            retainedMessageIds.has(message.id)
        )
      : messages;
    const messageAttachments = attachments ?? replacedMessage?.attachments;

    // 1. Create and add user message
    const userMessage: Message = {
      attachments:
        messageAttachments && messageAttachments.length > 0
          ? messageAttachments
          : undefined,
      connectors:
        sendOpts?.connectors && sendOpts.connectors.length > 0
          ? [...sendOpts.connectors]
          : undefined,
      content: content.trim(),
      conversationId: currentConvId,
      createdAt: Date.now(),
      id: crypto.randomUUID(),
      mode: currentMode,
      role: "user",
    };

    if (replacedMessage) {
      const discardedArtifactIds = new Set(
        messagesAfterReplacement.flatMap((message) => message.artifactIds ?? [])
      );
      if (discardedArtifactIds.size > 0) {
        setArtifacts((current) => {
          const next = current.filter(
            (artifact) => !discardedArtifactIds.has(artifact.id)
          );
          StorageService.saveArtifacts(next);
          return next;
        });
        if (activeArtifactId && discardedArtifactIds.has(activeArtifactId)) {
          setActiveArtifactId(null);
        }
      }
    }

    // Clear draft immediately
    setDraft("");

    // Update conversation title if first message
    const convMsgCount = retainedMessages.filter(
      (m) => m.conversationId === currentConvId
    ).length;
    const isDefaultTitle =
      !activeConversation.title ||
      activeConversation.title === "Nouvelle conversation" ||
      activeConversation.title === "Nouvelle discussion" ||
      activeConversation.title === "New conversation" ||
      activeConversation.title === "New chat" ||
      activeConversation.title === "Nueva conversación";
    if (convMsgCount === 0 || isDefaultTitle) {
      const suggestedTitle = conversationTitleFromPrompt(content, attachments);
      renameConversation(currentConvId, suggestedTitle);
    }

    // 2. Create placeholder assistant message with routed Run
    const initialRun = buildRunForMessage(content, "", {
      deepThink: useDeepThink,
      explicitAgent: sendOpts?.agents?.[0],
      mode: currentMode,
      wayId: userWay,
    });
    const assistantMessageId = crypto.randomUUID();
    const initialAssistantMessage: Message = {
      content: "",
      conversationId: currentConvId,
      createdAt: Date.now(),
      id: assistantMessageId,
      isPartial: true,
      mode: currentMode,
      reasoning: "",
      role: "assistant",
      run: initialRun,
    };

    const nextMessages = [
      ...retainedMessages,
      userMessage,
      initialAssistantMessage,
    ];
    setMessages(nextMessages);
    StorageService.saveMessages(nextMessages);

    // 3. Initiate stream
    setGenerationStatus("sending");
    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    let accumulatedContent = "";
    let accumulatedReasoning = "";
    const streamFileArtifactIds = new Map<string, string>();
    for (const existingArtifact of artifacts) {
      if (existingArtifact.conversationId === currentConvId) {
        streamFileArtifactIds.set(
          existingArtifact.title.replaceAll("\\", "/").replace(/^\/+/, ""),
          existingArtifact.id
        );
      }
    }

    try {
      setGenerationStatus("receiving");
      await AssistantRemoteService.streamResponse({
        agents: sendOpts?.agents,
        attachments: messageAttachments,
        callbacks: {
          onArtifact: (newArt) => {
            const artifact: Artifact = {
              ...newArt,
              conversationId: currentConvId,
              createdAt: Date.now(),
              id: `art-${Date.now()}`,
            };
            setArtifacts((prev) => {
              const updated = [artifact, ...prev];
              StorageService.saveArtifacts(updated);
              return updated;
            });
            // Link artifact to the message
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMessageId
                  ? {
                      ...m,
                      artifactIds: [...(m.artifactIds || []), artifact.id],
                    }
                  : m
              )
            );
            // Open artifact sidecar automatically in Produce mode
            setActiveArtifactId(artifact.id);
          },
          onChunk: (chunk: string) => {
            accumulatedContent += chunk;
            setMessages((prev) =>
              prev.map((m) => {
                if (m.id !== assistantMessageId) {
                  return m;
                }
                const updatedRun = buildRunForMessage(
                  content,
                  accumulatedContent,
                  {
                    explicitAgent: sendOpts?.agents?.[0],
                    mode: currentMode,
                    reasoning: accumulatedReasoning,
                    wayId: userWay,
                  }
                );
                return { ...m, content: accumulatedContent, run: updatedRun };
              })
            );
          },
          onComplete: (duration?: number) => {
            const isAborted = abortController.signal.aborted;
            const finalStatus: "interrupted" | "delivered" = isAborted
              ? "interrupted"
              : "delivered";
            setGenerationStatus(isAborted ? "aborted" : "completed");
            setMessages((prev) => {
              const updated: Message[] = prev.map((m) => {
                if (m.id !== assistantMessageId) {
                  return m;
                }
                const finalRun = buildRunForMessage(
                  content,
                  accumulatedContent,
                  {
                    explicitAgent: sendOpts?.agents?.[0],
                    mode: currentMode,
                    reasoning: accumulatedReasoning,
                    wayId: userWay,
                  }
                );
                return {
                  ...m,
                  isPartial: false,
                  reasoningDuration: duration ?? m.reasoningDuration,
                  run: finalRun,
                  status: finalStatus,
                };
              });
              StorageService.saveMessages(updated);
              return updated;
            });
          },
          onMissionFileEvent: (event: MissionFileActivity) => {
            const rawPath = event.file?.path ?? event.path ?? "";
            const normalizedPath = rawPath
              .replaceAll("\\", "/")
              .replace(/^\/+/, "");
            const hasSavedContent =
              (event.eventType === "file_saved" ||
                event.eventType === "file_content") &&
              Boolean(normalizedPath) &&
              typeof event.file?.content === "string";

            let linkedArtifactId: string | null = null;
            if (hasSavedContent) {
              const fileContent = event.file?.content ?? "";
              const fileLanguage =
                event.file?.language ||
                normalizedPath.split(".").pop() ||
                "text";
              linkedArtifactId =
                streamFileArtifactIds.get(normalizedPath) ??
                `file:${currentConvId}:${normalizedPath}`;
              streamFileArtifactIds.set(normalizedPath, linkedArtifactId);

              const targetArtifactId = linkedArtifactId;
              setArtifacts((prev) => {
                const now = Date.now();
                const existing = prev.find(
                  (artifact) =>
                    artifact.id === targetArtifactId ||
                    (artifact.conversationId === currentConvId &&
                      artifact.title
                        .replaceAll("\\", "/")
                        .replace(/^\/+/, "") === normalizedPath)
                );
                const resolvedArtifact: Artifact = existing
                  ? {
                      ...existing,
                      content: fileContent,
                      createdAt: now,
                      language: fileLanguage,
                      title: normalizedPath,
                      type: "code",
                    }
                  : {
                      content: fileContent,
                      conversationId: currentConvId,
                      createdAt: now,
                      id: targetArtifactId,
                      language: fileLanguage,
                      title: normalizedPath,
                      type: "code",
                    };
                const updated = existing
                  ? prev.map((artifact) =>
                      artifact.id === existing.id ? resolvedArtifact : artifact
                    )
                  : [resolvedArtifact, ...prev];
                StorageService.saveArtifacts(updated);
                return updated;
              });
            }

            setMessages((prev) => {
              const updated = prev.map((message) => {
                if (message.id !== assistantMessageId) {
                  return message;
                }
                const fileEvents = message.fileEvents ?? [];
                const alreadyRecorded = fileEvents.some(
                  (item) =>
                    item.missionId === event.missionId &&
                    item.sequence === event.sequence
                );
                const nextFileEvents = alreadyRecorded
                  ? fileEvents
                  : [...fileEvents, event].slice(-24);

                let nextArtifactIds = message.artifactIds;
                if (
                  linkedArtifactId &&
                  !(message.artifactIds ?? []).includes(linkedArtifactId)
                ) {
                  nextArtifactIds = [
                    ...(message.artifactIds ?? []),
                    linkedArtifactId,
                  ];
                }

                let nextMission = message.mission;
                if (hasSavedContent && message.mission) {
                  const fileRecord: MissionWorkspaceFile = {
                    checksum: event.file?.checksum ?? null,
                    content: event.file?.content ?? "",
                    language:
                      event.file?.language ||
                      normalizedPath.split(".").pop() ||
                      "text",
                    path: normalizedPath,
                    status: "saved",
                    version: event.file?.version ?? 1,
                  };
                  const existingFiles = message.mission.files ?? [];
                  const fileIndex = existingFiles.findIndex(
                    (f) =>
                      f.path.replaceAll("\\", "/").replace(/^\/+/, "") ===
                      normalizedPath
                  );
                  const nextFiles =
                    fileIndex >= 0
                      ? existingFiles.map((f, idx) =>
                          idx === fileIndex ? fileRecord : f
                        )
                      : [...existingFiles, fileRecord];
                  nextMission = {
                    ...message.mission,
                    files: nextFiles,
                  };
                }

                return {
                  ...message,
                  ...(nextArtifactIds === message.artifactIds
                    ? {}
                    : { artifactIds: nextArtifactIds }),
                  fileEvents: nextFileEvents,
                  ...(nextMission === message.mission
                    ? {}
                    : { mission: nextMission }),
                };
              });
              StorageService.saveMessages(updated);
              return updated;
            });
          },
          onMissionPlan: (missionId, plan) => {
            setMessages((prev) => {
              const updated = prev.map((m) =>
                m.id === assistantMessageId
                  ? {
                      ...m,
                      mission: {
                        id: missionId,
                        plan,
                        status: "planned" as const,
                      },
                    }
                  : m
              );
              StorageService.saveMessages(updated);
              return updated;
            });
          },
          onMissionRoute: (route) => {
            setMessages((prev) => {
              const updated = prev.map((m) =>
                m.id === assistantMessageId && m.mission
                  ? { ...m, mission: { ...m.mission, route } }
                  : m
              );
              StorageService.saveMessages(updated);
              return updated;
            });
          },
          onReasoningChunk: (chunk: string) => {
            accumulatedReasoning += chunk;
            setMessages((prev) =>
              prev.map((m) => {
                if (m.id !== assistantMessageId) {
                  return m;
                }
                const updatedRun = buildRunForMessage(
                  content,
                  accumulatedContent,
                  {
                    explicitAgent: sendOpts?.agents?.[0],
                    mode: currentMode,
                    reasoning: accumulatedReasoning,
                    wayId: userWay,
                  }
                );
                return {
                  ...m,
                  reasoning: accumulatedReasoning,
                  run: updatedRun,
                };
              })
            );
          },
          onSubAgentProgress: (progress: SubAgentProgress) => {
            setMessages((prev) => {
              const updated = prev.map((message) => {
                if (message.id !== assistantMessageId) {
                  return message;
                }
                const subagents = message.subagents ?? [];
                const existingIndex = subagents.findIndex(
                  (item) => item.timestamp === progress.timestamp
                );
                const nextSubagents = [...subagents];
                if (existingIndex >= 0) {
                  nextSubagents[existingIndex] = progress;
                } else {
                  nextSubagents.push(progress);
                }
                return { ...message, subagents: nextSubagents.slice(-3) };
              });
              StorageService.saveMessages(updated);
              return updated;
            });
          },
          onToolActivity: (activity: AssistantToolActivity) => {
            setMessages((prev) => {
              const updated = prev.map((message) => {
                if (message.id !== assistantMessageId) {
                  return message;
                }
                const activities = message.activities ?? [];
                const existing = activities.findIndex(
                  (item) => item.toolCallId === activity.toolCallId
                );
                const nextActivities = [...activities];
                if (existing >= 0) {
                  nextActivities[existing] = activity;
                } else {
                  nextActivities.push(activity);
                }
                return { ...message, activities: nextActivities };
              });
              StorageService.saveMessages(updated);
              return updated;
            });
          },
          onTitle: (nextTitle: string) => {
            const trimmed = nextTitle.trim();
            if (!trimmed) {
              return;
            }
            setConversations((prev) => {
              const target = prev.find((c) => c.id === currentConvId);
              if (!target) {
                return prev;
              }
              const currentTitle = target.title.trim().toLowerCase();
              const isPlaceholderOrInitial =
                !currentTitle ||
                currentTitle === "nouvelle discussion" ||
                currentTitle === "new chat" ||
                currentTitle === "nueva conversación" ||
                currentTitle === "nueva conversacion" ||
                trimmed !== target.title;
              if (!isPlaceholderOrInitial) {
                return prev;
              }
              const updated = prev.map((c) =>
                c.id === currentConvId ? { ...c, title: trimmed } : c
              );
              StorageService.saveConversations(updated);
              return updated;
            });
          },
        },
        connectors: sendOpts?.connectors,
        content: content.trim(),
        conversationId: currentConvId,
        conversationTitle: activeConversation.title,
        deepThink: useDeepThink,
        editTarget: replacedMessage
          ? {
              content: replacedMessage.content,
              createdAt: replacedMessage.createdAt,
              id: replacedMessage.id.startsWith("backend-")
                ? replacedMessage.id.slice("backend-".length)
                : replacedMessage.id,
            }
          : undefined,
        messageId: userMessage.id,
        mode: currentMode,
        signal: abortController.signal,
        spaceInstructions: currentSpace?.instructions,
        way: activeConversation.way || userWay,
        webSearch: useWebSearch,
      });
    } catch (err) {
      setGenerationStatus("error");
      const errStatus = "error";
      setMessages((prev) => {
        const updated: Message[] = prev.map((m) =>
          m.id === assistantMessageId
            ? {
                ...m,
                content:
                  accumulatedContent ||
                  (err instanceof Error
                    ? err.message
                    : "Une erreur est survenue lors de la génération de la réponse."),
                isPartial: false,
                status: errStatus,
              }
            : m
        );
        StorageService.saveMessages(updated);
        return updated;
      });
    } finally {
      abortControllerRef.current = null;
      refreshPower();
      setTimeout(() => {
        setGenerationStatus((s) =>
          s === "completed" || s === "aborted" || s === "error" ? "idle" : s
        );
      }, 1500);
    }
  };

  const stopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setGenerationStatus("aborted");
    }
  };

  const appendVoiceTranscripts = useCallback(
    (entries: Array<{ text: string; isUser: boolean }>) => {
      const cleaned = entries
        .map((entry) => ({ isUser: entry.isUser, text: entry.text.trim() }))
        .filter((entry) => entry.text.length > 0);
      if (cleaned.length === 0) {
        return;
      }

      const targetConvId =
        activeConversationId || createConversation(activeSpaceId);
      const baseTime = Date.now();
      const voiceMessages: Message[] = cleaned.map((entry, idx) => ({
        content: entry.text,
        conversationId: targetConvId,
        createdAt: baseTime + idx,
        id: `voice-${baseTime}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        mode,
        role: entry.isUser ? "user" : "assistant",
        status: "delivered",
      }));

      setMessages((prev) => {
        const updated = [...prev, ...voiceMessages];
        StorageService.saveMessages(updated);
        return updated;
      });

      const firstUserText = cleaned.find((entry) => entry.isUser)?.text;
      if (firstUserText) {
        const derivedTitle =
          firstUserText.length > 56
            ? `${firstUserText.slice(0, 53).trimEnd()}…`
            : firstUserText;
        setConversations((prev) => {
          const updated = prev.map((conv) => {
            if (conv.id !== targetConvId) {
              return conv;
            }
            const lower = conv.title.trim().toLowerCase();
            const isPlaceholder =
              !lower ||
              lower === "nouvelle discussion" ||
              lower === "new chat" ||
              lower === "nueva conversación" ||
              lower === "nueva conversacion";
            return isPlaceholder
              ? { ...conv, title: derivedTitle, updatedAt: baseTime }
              : { ...conv, updatedAt: baseTime };
          });
          StorageService.saveConversations(updated);
          return updated;
        });
      }
    },
    [activeConversationId, activeSpaceId, mode]
  );

  const startMission = async (
    missionId: string,
    assistantMessageId: string
  ) => {
    if (missionStartsRef.current.has(missionId)) {
      return;
    }
    const sourceMessage = messages.find(
      (message) => message.id === assistantMessageId
    );
    const mission = sourceMessage?.mission;
    if (
      !mission ||
      mission.id !== missionId ||
      mission.status === "ready" ||
      mission.status === "building"
    ) {
      return;
    }

    missionStartsRef.current.add(missionId);
    const idempotencyKey = mission.idempotencyKey || crypto.randomUUID();
    const updateMission = (updates: Partial<MissionRun>) => {
      setMessages((prev) => {
        const updated = prev.map((message) =>
          message.id === assistantMessageId && message.mission
            ? { ...message, mission: { ...message.mission, ...updates } }
            : message
        );
        StorageService.saveMessages(updated);
        return updated;
      });
    };

    updateMission({ error: undefined, idempotencyKey, status: "building" });

    // Live incremental sync during squad execution so files and 1-line steps
    // appear progressively in Chat and Code as the backend persists them.
    let lastSyncedSeq = 0;
    let pollClosed = false;
    let pollInFlight = false;
    const liveStreamedArtifacts = new Map<string, string>();
    const syncLiveEvents = async () => {
      if (pollClosed || pollInFlight) {
        return;
      }
      pollInFlight = true;
      try {
        const replayRes = await authenticatedFetch(
          `/api/idealy/missions/${encodeURIComponent(missionId)}/events?afterSequence=${lastSyncedSeq}`,
          { cache: "no-store", credentials: "same-origin" }
        );
        if (!replayRes.ok || pollClosed) {
          return;
        }
        const replay = (await replayRes.json().catch(() => null)) as {
          events?: Array<{
            event_type?: string;
            file_version?: number | null;
            mission_id?: string;
            path?: string | null;
            payload?: Record<string, unknown> | null;
            sequence?: number;
          }>;
          files?: Array<{
            checksum?: string | null;
            content?: string;
            language?: string | null;
            path?: string;
            status?: string;
            version?: number;
          }>;
          lastSequence?: number;
        } | null;
        if (!replay || pollClosed) {
          return;
        }
        if (
          typeof replay.lastSequence === "number" &&
          replay.lastSequence > lastSyncedSeq
        ) {
          lastSyncedSeq = replay.lastSequence;
        }
        const validFiles = (replay.files ?? []).filter(
          (f): f is MissionWorkspaceFile =>
            Boolean(
              f && typeof f.path === "string" && typeof f.content === "string"
            )
        );
        const mappedEvents: MissionFileActivity[] = (replay.events ?? [])
          .filter(
            (
              ev
            ): ev is NonNullable<typeof replay.events>[number] & {
              sequence: number;
              event_type: string;
            } =>
              Boolean(
                ev &&
                  typeof ev.sequence === "number" &&
                  typeof ev.event_type === "string"
              )
          )
          .map((ev) => ({
            eventType: ev.event_type,
            missionId: ev.mission_id || missionId,
            path: ev.path ?? undefined,
            payload: ev.payload ?? undefined,
            sequence: ev.sequence,
          }));

        if (validFiles.length > 0) {
          const now = Date.now();
          const nextArtifacts: Artifact[] = validFiles.map((file, index) => {
            const normPath = file.path
              .replaceAll("\\", "/")
              .replace(/^\/+/, "");
            const id =
              liveStreamedArtifacts.get(normPath) ??
              `mission-${missionId}-${normPath}`;
            liveStreamedArtifacts.set(normPath, id);
            return {
              content: file.content,
              conversationId: sourceMessage.conversationId,
              createdAt: now + index,
              id,
              language: file.language || normPath.split(".").pop() || "text",
              title: normPath,
              type: "code",
            };
          });
          const nextArtifactIds = nextArtifacts.map((a) => a.id);
          setArtifacts((prev) => {
            const updated = [
              ...nextArtifacts,
              ...prev.filter((a) => !nextArtifactIds.includes(a.id)),
            ];
            StorageService.saveArtifacts(updated);
            return updated;
          });
          setMessages((prev) => {
            const updated = prev.map((message) => {
              if (message.id !== assistantMessageId) return message;
              const existingEvents = message.fileEvents ?? [];
              const mergedEvents = [...existingEvents];
              for (const ev of mappedEvents) {
                if (
                  !mergedEvents.some(
                    (e) =>
                      e.missionId === ev.missionId && e.sequence === ev.sequence
                  )
                ) {
                  mergedEvents.push(ev);
                }
              }
              return {
                ...message,
                artifactIds: [
                  ...new Set([
                    ...(message.artifactIds || []),
                    ...nextArtifactIds,
                  ]),
                ],
                fileEvents: mergedEvents.slice(-24),
                mission: message.mission
                  ? { ...message.mission, files: validFiles }
                  : message.mission,
              };
            });
            StorageService.saveMessages(updated);
            return updated;
          });
        } else if (mappedEvents.length > 0) {
          setMessages((prev) =>
            prev.map((message) => {
              if (message.id !== assistantMessageId) return message;
              const existingEvents = message.fileEvents ?? [];
              const mergedEvents = [...existingEvents];
              for (const ev of mappedEvents) {
                if (
                  !mergedEvents.some(
                    (e) =>
                      e.missionId === ev.missionId && e.sequence === ev.sequence
                  )
                ) {
                  mergedEvents.push(ev);
                }
              }
              return { ...message, fileEvents: mergedEvents.slice(-24) };
            })
          );
        }
      } catch {
        // Non-fatal live replay poll failure
      } finally {
        pollInFlight = false;
      }
    };
    const pollTimer = window.setInterval(() => {
      void syncLiveEvents();
    }, 1100);
    void syncLiveEvents();

    try {
      const response = await authenticatedFetch(
        `/api/idealy/missions/${encodeURIComponent(missionId)}/squad`,
        {
          body: JSON.stringify({ idempotencyKey }),
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          method: "POST",
        }
      );
      const result = (await response.json().catch(() => null)) as {
        status?: unknown;
        error?: unknown;
        buildVerification?: {
          command?: unknown;
          durationMs?: unknown;
          error?: unknown;
          runtime?: unknown;
          status?: unknown;
          stderr?: unknown;
          stdout?: unknown;
        };
      } | null;
      if (!response.ok) {
        const message =
          typeof result?.error === "string"
            ? result.error
            : `Le backend a refusé le lancement de la mission (${response.status}).`;
        throw new Error(message);
      }

      let files: MissionWorkspaceFile[] = [];
      let fileLoadError: string | undefined;
      try {
        const filesResponse = await authenticatedFetch(
          `/api/idealy/missions/${encodeURIComponent(missionId)}/files`,
          {
            credentials: "same-origin",
          }
        );
        const filePayload = (await filesResponse.json().catch(() => null)) as {
          files?: unknown;
          error?: unknown;
        } | null;
        if (!filesResponse.ok) {
          fileLoadError =
            typeof filePayload?.error === "string"
              ? filePayload.error
              : "La mission est terminée, mais ses fichiers ne sont pas encore accessibles.";
        } else if (Array.isArray(filePayload?.files)) {
          files = filePayload.files.filter(
            (file): file is MissionWorkspaceFile =>
              Boolean(
                file &&
                  typeof file === "object" &&
                  "path" in file &&
                  typeof file.path === "string" &&
                  "content" in file &&
                  typeof file.content === "string"
              )
          );
        }
      } catch {
        fileLoadError =
          "La mission est terminée, mais ses fichiers n’ont pas pu être chargés.";
      }

      const status: MissionRun["status"] =
        result?.status === "ready" ? "ready" : "needs-fix";
      const build = result?.buildVerification;
      const buildVerification =
        build &&
        ["passed", "failed", "not-configured", "unsupported"].includes(
          String(build.status)
        )
          ? {
              status: build.status as MissionBuildVerification["status"],
              ...(typeof build.runtime === "string"
                ? {
                    runtime:
                      build.runtime as MissionBuildVerification["runtime"],
                  }
                : {}),
              ...(typeof build.command === "string"
                ? { command: build.command }
                : {}),
              ...(typeof build.durationMs === "number"
                ? { durationMs: build.durationMs }
                : {}),
              ...(typeof build.error === "string"
                ? { error: build.error }
                : {}),
              ...(typeof build.stderr === "string"
                ? { stderr: build.stderr }
                : {}),
              ...(typeof build.stdout === "string"
                ? { stdout: build.stdout }
                : {}),
            }
          : undefined;
      updateMission({ buildVerification, error: fileLoadError, files, status });

      if (files.length > 0) {
        const createdAt = Date.now();
        const generatedArtifacts: Artifact[] = files.map((file, index) => {
          const normPath = file.path.replaceAll("\\", "/").replace(/^\/+/, "");
          return {
            content: file.content,
            conversationId: sourceMessage.conversationId,
            createdAt: createdAt + index,
            id: `mission-${missionId}-${normPath}`,
            language: file.language || normPath.split(".").pop() || "text",
            title: normPath,
            type: "code",
          };
        });
        const artifactIds = generatedArtifacts.map((artifact) => artifact.id);
        setArtifacts((prev) => {
          const updated = [
            ...generatedArtifacts,
            ...prev.filter((artifact) => !artifactIds.includes(artifact.id)),
          ];
          StorageService.saveArtifacts(updated);
          return updated;
        });
        setMessages((prev) => {
          const updated = prev.map((message) =>
            message.id === assistantMessageId
              ? {
                  ...message,
                  artifactIds: [
                    ...new Set([
                      ...(message.artifactIds || []),
                      ...artifactIds,
                    ]),
                  ],
                }
              : message
          );
          StorageService.saveMessages(updated);
          return updated;
        });
        if (generatedArtifacts[0] && status === "ready") {
          setActiveArtifactId(generatedArtifacts[0].id);
        }
      }
    } catch (error) {
      updateMission({
        error:
          error instanceof Error
            ? error.message
            : "Impossible de lancer la mission.",
        idempotencyKey,
        status: "planned",
      });
    } finally {
      pollClosed = true;
      window.clearInterval(pollTimer);
      missionStartsRef.current.delete(missionId);
      refreshPower();
    }
  };

  // Confirm modal helper
  const openConfirmModal = (data: Omit<ConfirmModalData, "isOpen">) => {
    setConfirmModal({ ...data, isOpen: true });
  };

  const closeConfirmModal = () => {
    setConfirmModal(null);
  };

  // Global Keyboard shortcuts (Ctrl+K, Esc)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl+K or Cmd+K opens Command Palette
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
      }
      // Escape closes open modals in reverse order
      if (e.key === "Escape") {
        if (confirmModal) {
          closeConfirmModal();
        } else if (isCommandPaletteOpen) {
          setIsCommandPaletteOpen(false);
        } else if (isSettingsOpen) {
          setIsSettingsOpen(false);
        } else if (isSpaceModalOpen) {
          setIsSpaceModalOpen(false);
        } else if (isMobileDrawerOpen) {
          setIsMobileDrawerOpen(false);
        } else if (activeArtifactId) {
          setActiveArtifactId(null);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    confirmModal,
    isCommandPaletteOpen,
    isSettingsOpen,
    isSpaceModalOpen,
    isMobileDrawerOpen,
    activeArtifactId,
    closeConfirmModal,
  ]);

  return (
    <AppContext.Provider
      value={{
        activeArtifact,
        activeConversation,
        activeMessages,
        activePage,
        activeSpace,
        appendVoiceTranscripts,
        artifacts,
        closeArtifact,
        closeConfirmModal,
        confirmModal,
        conversations,
        conversationsHasMore,
        createConversation,
        createSpace,
        deepThink,
        deleteConversation,
        deleteSpace,
        draft,
        exportConversation,
        generationStatus,
        isCommandPaletteOpen,
        isLoadingActiveMessages,
        isLoadingConversations,
        isMobileDrawerOpen,
        isSettingsOpen,
        isSpaceModalOpen,
        language,
        loadMoreConversations,
        messages,
        mode,
        openArtifact,
        openConfirmModal,
        remainingWayChanges,
        renameConversation,
        sendMessage,
        setActiveConversationId,
        setActivePage,
        setActiveSpaceId,
        setDeepThink,
        setDraft,
        setIsCommandPaletteOpen,
        setIsMobileDrawerOpen,
        setIsSettingsOpen,
        setIsSpaceModalOpen,
        setLanguage,
        setMode,
        setTheme,
        setUserWay,
        setWebSearch,
        spaces,
        startMission,
        stopGeneration,
        theme,
        toggleArchiveConversation,
        togglePinConversation,
        updateArtifactContent,
        updateMissionFile,
        updateSpace,
        userWay,
        webSearch,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = (): AppContextValue => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp must be used within an AppProvider");
  }
  return context;
};
