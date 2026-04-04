// Feature: admin — analytics dashboard, user management, question bank, billing

// Types
export type {
  UserRole,
  UserWithRole,
  AnalyticsData,
  TimeSeriesPoint,
  ComplaintEntry,
  BlockerEntry,
  PeakHourEntry,
  DateRange,
  QuestionBankItem,
  PaginatedResponse,
  AdminTab,
} from "./types/admin.types";
export { AuditAction } from "./types/admin.types";

// Store
export { useAdminStore } from "./stores/admin.store";

// Hooks
export { useAnalytics } from "./hooks/useAnalytics";
export { useUsers, useUpdateUserRole, useCreateUser, useDeleteUser } from "./hooks/useUsers";
export { useQuestionBank, useBulkQuestionAction } from "./hooks/useQuestionBank";

// Components
export { AdminSidebar } from "./components/AdminSidebar";
export { StatsCard } from "./components/StatsCard";
export { AnalyticsWidget } from "./components/AnalyticsWidget";
export { DateRangeSelector } from "./components/DateRangeSelector";
export { UserRow } from "./components/UserRow";
export { QuestionBankRow } from "./components/QuestionBankRow";

// Containers
export { AdminDashboardContainer } from "./containers/AdminDashboardContainer";
export { UserManagementContainer } from "./containers/UserManagementContainer";
export { QuestionBankEditorContainer } from "./containers/QuestionBankEditorContainer";
