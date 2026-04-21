import { render, screen } from "@testing-library/react";
import { describe, it, expect } from "vitest";
import { axe } from "vitest-axe";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Spinner } from "@/components/ui/spinner";

// vitest-axe matchers registered in setup.ts

describe("Button", () => {
  it("renders without errors", () => {
    render(<Button>Click me</Button>);
    expect(screen.getByRole("button", { name: "Click me" })).toBeInTheDocument();
  });

  it("applies variant classes", () => {
    render(<Button variant="destructive">Delete</Button>);
    const btn = screen.getByRole("button", { name: "Delete" });
    expect(btn.className).toContain("text-white");
    expect(btn.className).toContain("focus-visible:ring-[hsl(var(--danger))]");
  });

  it("meets 44px minimum touch target", () => {
    render(<Button>Touch</Button>);
    const btn = screen.getByRole("button", { name: "Touch" });
    expect(btn.className).toContain("min-h-[2.75rem]");
  });

  it("supports disabled state", () => {
    render(<Button disabled>Disabled</Button>);
    expect(screen.getByRole("button", { name: "Disabled" })).toBeDisabled();
  });
});

describe("Input", () => {
  it("renders without errors", () => {
    render(<Input label="Email" />);
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
  });

  it("shows error state", () => {
    render(<Input label="Email" id="email" error="Required field" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Required field");
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
  });

  it("connects label to input via id", () => {
    render(<Input label="Password" id="pass" />);
    const input = screen.getByLabelText("Password");
    expect(input).toHaveAttribute("id", "pass");
  });
});

describe("Card", () => {
  it("renders header, content, and children", () => {
    render(
      <Card>
        <CardHeader>
          <CardTitle>Test Card</CardTitle>
        </CardHeader>
        <CardContent>
          <p>Card body</p>
        </CardContent>
      </Card>,
    );
    expect(screen.getByText("Test Card")).toBeInTheDocument();
    expect(screen.getByText("Card body")).toBeInTheDocument();
  });
});

describe("Badge", () => {
  it("renders with correct variant", () => {
    render(<Badge variant="success">Active</Badge>);
    const badge = screen.getByText("Active");
    expect(badge.className).toContain("text-[hsl(var(--success))]");
    expect(badge.className).toContain("border-[hsl(var(--success)/0.2)]");
  });
});

describe("Alert", () => {
  it("renders with role=alert", () => {
    render(<Alert variant="error">Something went wrong</Alert>);
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
  });
});

describe("Spinner", () => {
  it("has accessible loading label", () => {
    render(<Spinner />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByText("Loading")).toBeInTheDocument();
  });
});

describe("Accessibility (axe)", () => {
  it("Button passes axe checks", async () => {
    const { container } = render(<Button>Accessible Button</Button>);
    const results = await axe(container);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (expect(results) as any).toHaveNoViolations();
  });

  it("Input with label passes axe checks", async () => {
    const { container } = render(<Input label="Email address" id="email" />);
    const results = await axe(container);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (expect(results) as any).toHaveNoViolations();
  });
});
