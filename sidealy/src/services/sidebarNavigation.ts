import { LayoutGrid, Plug } from "lucide-react";

export const SIDEBAR_NAV_ITEMS = [
  { icon: LayoutGrid, key: "library", labelKey: "sidebar.library" },
  { icon: Plug, key: "connectors", labelKey: "sidebar.connectors" },
] as const;
