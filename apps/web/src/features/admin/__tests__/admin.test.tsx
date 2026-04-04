import { render, screen } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";
import { StatsCard } from "../components/StatsCard";
import { AnalyticsWidget } from "../components/AnalyticsWidget";
import { UserRow } from "../components/UserRow";
import { QuestionBankRow } from "../components/QuestionBankRow";
import type { UserWithRole, QuestionBankItem } from "../types/admin.types";

// Mock next/navigation for AdminSidebar
vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
}));

// Mock auth provider for AdminSidebar
vi.mock("@/providers/auth-provider", () => ({
  useAuth: () => ({ user: { sub: "u1", role: "SUPER_ADMIN", fid: "f1" }, isLoading: false }),
}));

// Dynamically import AdminSidebar after mocking
const { AdminSidebar } = await import("../components/AdminSidebar");

// --- StatsCard ---
describe("StatsCard", () => {
  it("renders value and label", () => {
    render(<StatsCard label="Completion Rate" value="87%" />);
    expect(screen.getByText("Completion Rate")).toBeInTheDocument();
    expect(screen.getByText("87%")).toBeInTheDocument();
  });

  it("renders trend indicator when provided", () => {
    render(<StatsCard label="Calls" value={42} trend="up" trendLabel="+5 this week" />);
    expect(screen.getByText("+5 this week")).toBeInTheDocument();
  });
});

// --- AnalyticsWidget ---
describe("AnalyticsWidget", () => {
  it("shows loading spinner", () => {
    render(
      <AnalyticsWidget title="Test Widget" isLoading>
        <p>Content</p>
      </AnalyticsWidget>,
    );
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.queryByText("Content")).not.toBeInTheDocument();
  });

  it("shows error message", () => {
    render(
      <AnalyticsWidget title="Test Widget" isError>
        <p>Content</p>
      </AnalyticsWidget>,
    );
    expect(screen.getByText(/failed to load/i)).toBeInTheDocument();
  });

  it("shows retry button on error when onRetry provided", () => {
    const onRetry = vi.fn();
    render(
      <AnalyticsWidget title="Test Widget" isError onRetry={onRetry}>
        <p>Content</p>
      </AnalyticsWidget>,
    );
    expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });

  it("shows empty state", () => {
    render(
      <AnalyticsWidget title="Test Widget" isEmpty>
        <p>Content</p>
      </AnalyticsWidget>,
    );
    expect(screen.getByText(/no data available/i)).toBeInTheDocument();
  });
});

// --- UserRow ---
describe("UserRow", () => {
  const mockUser: UserWithRole = {
    id: "u1",
    email: "jane@hospital.com",
    name: "Jane Doe",
    role: "NURSE",
    facilityId: "f1",
    lastLoginAt: "2025-03-01T12:00:00Z",
    createdAt: "2025-01-01T00:00:00Z",
  };

  it("renders user info and role dropdown", () => {
    const onRoleChange = vi.fn();
    render(
      <table>
        <tbody>
          <UserRow user={mockUser} onRoleChange={onRoleChange} />
        </tbody>
      </table>,
    );
    expect(screen.getByText("Jane Doe")).toBeInTheDocument();
    expect(screen.getByText("jane@hospital.com")).toBeInTheDocument();
    expect(screen.getByLabelText("Role for Jane Doe")).toBeInTheDocument();
  });
});

// --- QuestionBankRow ---
describe("QuestionBankRow", () => {
  const mockQuestion: QuestionBankItem = {
    id: "q1",
    text: "Do you have any allergies?",
    category: "Medical History",
    source: "llm_suggested",
    status: "pending",
    createdAt: "2025-03-01T00:00:00Z",
    updatedAt: "2025-03-01T00:00:00Z",
  };

  it("renders approve and reject buttons", () => {
    const onSelect = vi.fn();
    const onApprove = vi.fn();
    const onReject = vi.fn();
    render(
      <table>
        <tbody>
          <QuestionBankRow
            question={mockQuestion}
            isSelected={false}
            onSelect={onSelect}
            onApprove={onApprove}
            onReject={onReject}
          />
        </tbody>
      </table>,
    );
    expect(screen.getByText("Do you have any allergies?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /approve question/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /reject question/i })).toBeInTheDocument();
  });
});

// --- AdminSidebar ---
describe("AdminSidebar", () => {
  it("renders sub-navigation links", () => {
    render(<AdminSidebar />);
    expect(screen.getByText("Analytics")).toBeInTheDocument();
    expect(screen.getByText("Users")).toBeInTheDocument();
    expect(screen.getByText("Questions")).toBeInTheDocument();
    expect(screen.getByText("Billing")).toBeInTheDocument();
  });

  it("has navigation landmark", () => {
    render(<AdminSidebar />);
    expect(screen.getByRole("navigation", { name: /admin/i })).toBeInTheDocument();
  });

  it("shows Global Settings link for SUPER_ADMIN users", () => {
    render(<AdminSidebar />);
    expect(screen.getByText("Global Settings")).toBeInTheDocument();
  });
});
