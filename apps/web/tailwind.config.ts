import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}", "../../packages/ui/src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      screens: {
        // Tablet-first: primary breakpoint range 768-1024px
        tablet: "768px",
        desktop: "1024px",
        wide: "1440px",
      },
      fontSize: {
        // 16px min base font for clinical readability
        base: ["1rem", { lineHeight: "1.5" }],
      },
      spacing: {
        // 44x44px minimum touch targets (WCAG 2.1 AA)
        "touch-min": "2.75rem",
      },
    },
  },
  plugins: [],
};

export default config;
