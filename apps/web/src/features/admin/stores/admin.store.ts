import { create } from "zustand";
import type { DateRange, AdminTab } from "../types/admin.types";

function daysAgo(n: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(0, 0, 0, 0);
  return d;
}

interface AdminState {
  /** Currently active admin sub-tab */
  activeTab: AdminTab;
  setActiveTab: (tab: AdminTab) => void;

  /** Date range for analytics queries */
  dateRange: DateRange;
  setDateRange: (range: DateRange) => void;

  /** Question bank category filter */
  questionCategoryFilter: string | null;
  setQuestionCategoryFilter: (cat: string | null) => void;

  /** Question bank page */
  questionPage: number;
  setQuestionPage: (page: number) => void;
}

export const useAdminStore = create<AdminState>((set) => ({
  activeTab: "analytics",
  setActiveTab: (tab) => set({ activeTab: tab }),

  dateRange: {
    from: daysAgo(7),
    to: new Date(),
    label: "Last 7 days",
  },
  setDateRange: (range) => set({ dateRange: range }),

  questionCategoryFilter: null,
  setQuestionCategoryFilter: (cat) => set({ questionCategoryFilter: cat }),

  questionPage: 1,
  setQuestionPage: (page) => set({ questionPage: page }),
}));
