import { Bell, LayoutGrid, Plug } from "lucide-react";

export const SIDEBAR_NAV_ITEMS = [
  { icon: LayoutGrid, key: "library", labelKey: "sidebar.library" },
  { icon: Bell, key: "notifications", labelKey: "sidebar.notifications" },
  { icon: Plug, key: "connectors", labelKey: "sidebar.connectors" },
] as const;
