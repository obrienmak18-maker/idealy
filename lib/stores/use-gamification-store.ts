import { create } from "zustand";
import type { IdealyWay } from "@/lib/idealy/product-contract";

type GamificationState = {
  currentWay: IdealyWay | null;
  setWay: (way: IdealyWay | null) => void;
};

// The profile API is the source of the selected Way and Power balance. Keep
// this UI cache empty until that profile is loaded instead of inventing values.
export const useGamificationStore = create<GamificationState>((set) => ({
  currentWay: null,
  setWay: (way) => set({ currentWay: way }),
}));
