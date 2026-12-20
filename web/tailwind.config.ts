import type { Config } from "tailwindcss";
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: { extend: {
    colors: {
      canvas: "#F5F6F5", surface: "#FFFFFF", ink: "#191B1D", muted: "#777C80", side: "#17191B",
      line: "#E9EAE8", accent: "#B94F2A", soft: "#F1F2F0",
      // severity: muted, used only to communicate risk
      sev: { low: "#6C7A70", mod: "#8A7440", high: "#B94F2A", severe: "#9B2F2F" },
    },
    fontFamily: { sans: ["var(--font-inter)", "system-ui", "Segoe UI", "sans-serif"] },
    borderRadius: { xl: "12px", "2xl": "14px" },
  } },
  plugins: [],
} satisfies Config;
