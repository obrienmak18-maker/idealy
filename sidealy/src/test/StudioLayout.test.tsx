import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StudioLayout } from "../components/studio/studio-layout";
import { Header } from "../components/layout/Header";
import { StudioTopBar } from "../components/studio/studio-top-bar";

const mockApp = vi.hoisted(() => ({
  activeConversation: { id: "project-1", isPinned: false, title: "Studio Project" },
  activeMessages: [],
  artifacts: [],
  createConversation: vi.fn(() => "conversation-2"),
  deleteConversation: vi.fn(),
  exportConversation: vi.fn(),
  openConfirmModal: vi.fn(),
  renameConversation: vi.fn(),
  setIsMobileDrawerOpen: vi.fn(),
  togglePinConversation: vi.fn(),
}));

vi.mock("../context/AppContext", () => ({ useApp: () => mockApp }));
vi.mock("../services/i18n", () => ({
  useTranslation: () => {
    const labels: Record<string, string> = {
      "common.publish": "Publish",
      "common.share": "Share",
      "sidebar.newChat": "New chat",
      "studio.code": "Code",
      "studio.chooseRoute": "Choose preview route",
      "studio.database": "Database",
      "studio.mobileNavigation": "Chat and Studio",
      "studio.more": "More",
      "studio.preview": "Preview",
      "studio.studioView": "Studio",
      "studio.chatView": "Chat",
    };
    return {
      t: (key: string) => labels[key] ?? key,
      ti: (key: string) => key,
    };
  },
}));

let observedContainerWidth = 0;

class ControlledResizeObserver {
  constructor(private callback: ResizeObserverCallback) {}

  observe(target: Element) {
    this.callback(
      [
        {
          contentRect: { width: observedContainerWidth } as DOMRectReadOnly,
          target,
        } as ResizeObserverEntry,
      ],
      this as unknown as ResizeObserver,
    );
  }

  disconnect() {}
  unobserve() {}
}

function renderStudio(
  width: number,
  focusWorkspace = false,
  containerWidth = width,
) {
  observedContainerWidth = containerWidth;
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    value: width,
    writable: true,
  });
  return render(
    <StudioLayout
      leftPane={<div>Chat content</div>}
      focusWorkspace={focusWorkspace}
      rightPane={<div>Studio content</div>}
      topBar={<header>Project header</header>}
    />,
  );
}

describe("StudioLayout responsive composition", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    observedContainerWidth = 0;
    vi.stubGlobal("ResizeObserver", ControlledResizeObserver);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps phone navigation focused on Chat until Studio is selected", () => {
    renderStudio(390);

    expect(screen.getByText("Project header")).toBeInTheDocument();
    expect(screen.getByText("Chat content")).toBeInTheDocument();
    expect(screen.queryByText("Studio content")).not.toBeInTheDocument();
    expect(screen.queryByRole("separator")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Studio" }));

    expect(screen.getByText("Studio content")).toBeInTheDocument();
    expect(screen.queryByText("Chat content")).not.toBeInTheDocument();
  });

  it("uses the same focused single-pane interaction on tablet portrait", () => {
    renderStudio(820);

    expect(screen.getByRole("group", { name: "Chat and Studio" })).toBeInTheDocument();
    expect(screen.queryByRole("separator")).not.toBeInTheDocument();
    expect(screen.getByText("Chat content")).toBeInTheDocument();
    expect(screen.queryByText("Studio content")).not.toBeInTheDocument();
  });

  it("uses the measured workspace width instead of the wider browser viewport", () => {
    // A 1024px tablet landscape viewport can leave only 780px after the app rail.
    renderStudio(1024, false, 780);

    expect(screen.getByRole("group", { name: "Chat and Studio" })).toBeInTheDocument();
    expect(screen.queryByRole("separator")).not.toBeInTheDocument();
    expect(screen.getByText("Chat content")).toBeInTheDocument();
    expect(screen.queryByText("Studio content")).not.toBeInTheDocument();
  });

  it("allows a tablet landscape split when the measured workspace has room", () => {
    renderStudio(1024, false, 900);

    expect(screen.getByRole("separator")).toBeInTheDocument();
    expect(screen.getByText("Chat content")).toBeInTheDocument();
    expect(screen.getByText("Studio content")).toBeInTheDocument();
  });

  it("keeps the resizable split for a desktop-width workspace", () => {
    renderStudio(1280);

    expect(screen.getByRole("separator")).toBeInTheDocument();
    expect(screen.getByText("Chat content")).toBeInTheDocument();
    expect(screen.getByText("Studio content")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Chat and Studio" })).not.toBeInTheDocument();
  });

  it("clamps a saved split ratio to the real minimum pane widths after resize", () => {
    localStorage.setItem("idealy_split_ratio", "0.75");
    renderStudio(900, false, 900);

    expect(screen.getByRole("separator")).toBeInTheDocument();
    expect(screen.getByText("Chat content").parentElement).toHaveStyle({
      width: "48.89%",
    });
  });

  it("gives mobile document viewing the full screen without stacked Studio chrome", () => {
    renderStudio(390, true);

    expect(screen.getByText("Studio content")).toBeInTheDocument();
    expect(screen.queryByText("Chat content")).not.toBeInTheDocument();
    expect(screen.queryByText("Project header")).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Chat and Studio" })).not.toBeInTheDocument();
  });

  it("shows one compact project header in Chat and reveals Studio actions only on demand", () => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390, writable: true });
    const onTabChange = vi.fn();
    const onPublish = vi.fn();
    const onRouteChange = vi.fn();

    render(
      <StudioLayout
        leftPane={<Header inStudio />}
        rightPane={<div>Studio workspace</div>}
        topBar={
          <StudioTopBar
            activeTab="preview"
            onPublish={onPublish}
            onRouteChange={onRouteChange}
            onTabChange={onTabChange}
            routes={[{ label: "Home", path: "/" }, { label: "Settings", path: "/settings" }]}
          />
        }
      />,
    );

    expect(screen.getAllByText("Studio Project")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Ouvrir le menu de navigation" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New chat" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Chat and Studio" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Mode Studio" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Publish" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Studio" }));

    expect(screen.getByRole("navigation", { name: "Mode Studio" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publish" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Share" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Choose preview route" }));
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    expect(onRouteChange).toHaveBeenCalledWith("/settings");
  });
});
