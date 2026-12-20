import type { Config } from "tailwindcss";
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: { extend: { colors: {
    cream: "#fff8ef", sand: "#f3e6d3", ember: "#b4491f", emberdark: "#7a2e12", ink: "#2b1d14",
    frost: "#2f4a6b", night: "#14263d", dusk: "#243b5a", glow: "#e8743b", mist: "#e8eef5", ok: "#1f7a4d", warn: "#b7791f", bad: "#b83232" },
    fontFamily: { display: ["Georgia", "serif"], sans: ["system-ui", "Segoe UI", "sans-serif"] } } },
  plugins: [],
} satisfies Config;
