import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}", "../../packages/ui/src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["'Manrope'", "system-ui", "sans-serif"],
        heading: ["'Fraunces'", "Georgia", "serif"],
      },
      screens: {
        tablet: "768px",
        desktop: "1024px",
        wide: "1440px",
      },
      fontSize: {
        base: ["1rem", { lineHeight: "1.5" }],
      },
      spacing: {
        "touch-min": "2.75rem",
      },
      colors: {
        clinical: {
          DEFAULT: "hsl(var(--clinical))",
          light: "hsl(var(--primary-soft))",
          dark: "hsl(var(--clinical))",
        },
        sidebar: {
          bg: "hsl(var(--sidebar-bg))",
          text: "hsl(var(--sidebar-text))",
          active: "hsl(var(--sidebar-active))",
        },
      },
      boxShadow: {
        card: "0 18px 45px -28px hsl(222 34% 17% / 0.28), 0 2px 0 hsl(0 0% 100% / 0.55) inset",
        "card-hover":
          "0 28px 65px -32px hsl(222 34% 17% / 0.34), 0 2px 0 hsl(0 0% 100% / 0.62) inset",
        nav: "0 0 0 1px hsl(var(--border) / 0.75), 0 18px 40px -28px hsl(222 34% 17% / 0.25)",
        glow: "0 24px 54px -28px hsl(var(--primary) / 0.5), 0 0 0 1px hsl(var(--primary) / 0.12)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "fade-in": {
          from: { opacity: "0", transform: "translateY(4px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "float-up": {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-6px)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "fade-in": "fade-in 0.3s ease-out forwards",
        "float-up": "float-up 6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
