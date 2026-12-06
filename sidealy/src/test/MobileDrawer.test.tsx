import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockApp = vi.hoisted(() => ({
  activeConversation: null,
  activePage: "chat",
  activeSpace: { id: "space-1", name: "Main" },
  artifacts: [],
  conversations: [
    {
      id: "conversation-1",
      isArchived: false,
      isPinned: false,
      spaceId: "space-1",
      title: "Friendly greeting",
      updatedAt: 1,
    },
  ],
  conversationsHasMore: false,
  createConversation: vi.fn(),
  deleteConversation: vi.fn(),
  exportConversation: vi.fn(),
  isLoadingConversations: false,
  isMobileDrawerOpen: true,
  loadMoreConversations: vi.fn(),
  messages: [
    {
      conversationId: "conversation-1",
      createdAt: 1,
      id: "msg-1",
      mode: "chat",
      role: "user",
      content: "Hello",
    },
  ],
  openArtifact: vi.fn(),
  openConfirmModal: vi.fn(),
  setActiveConversationId: vi.fn(),
  setActivePage: vi.fn(),
  setActiveSpaceId: vi.fn(),
  setIsCommandPaletteOpen: vi.fn(),
  setIsMobileDrawerOpen: vi.fn(),
  spaces: [{ id: "space-1", name: "Main" }],
  toggleArchiveConversation: vi.fn(),
  togglePinConversation: vi.fn(),
}));

vi.mock("../context/AppContext", () => ({ useApp: () => mockApp }));
vi.mock("../services/i18n", () => ({
  useTranslation: () => ({
    t: (key: string) =>
      ({
        "sidebar.connectors": "Connectors",
        "sidebar.library": "Library",
        "sidebar.newChat": "New chat",
        "sidebar.notifications": "Notifications",
        "sidebar.search": "Search",
      })[key] ?? key,
    ti: (key: string) => key,
  }),
}));
vi.mock("../components/layout/AccountChip", () => ({
  AccountChip: () => <div>Account</div>,
}));
vi.mock("../components/credits/CreditsPill", () => ({
  CreditsPill: () => <div>Credits</div>,
}));
vi.mock("../components/branding/IdealyLogo", () => ({
  IdealyLogo: () => <div>Idealy</div>,
}));

import { MobileDrawer } from "../components/layout/MobileDrawer";

describe("MobileDrawer navigation parity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("keeps only the current primary destinations and conversation rows", () => {
    const { container } = render(<MobileDrawer />);

    expect(screen.getByRole("button", { name: "Library" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Notifications" })).toBeNull();
    expect(screen.getByRole("button", { name: "Connectors" })).toBeVisible();
    expect(screen.queryByRole("button", { name: /agents/i })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Friendly greeting" })
    ).toBeVisible();
    expect(container.querySelector(".lucide-message-square")).toBeNull();
    expect(screen.getByRole("button", { name: "New chat" })).toHaveClass(
      "bg-gradient-to-r"
    );
  });
});
