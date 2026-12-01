import type { Config } from "tailwindcss";

// The client's brand (docs/brand.md). Use these names in screens; never type hex codes there.
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { 900: "#03142a", DEFAULT: "#051e39", 700: "#0a2b4c", 500: "#16456f", 200: "#93a8bd" },
        gold: { 700: "#a9741f", DEFAULT: "#d49836", hover: "#e2a744", 100: "#f6ead4" },
        paper: { DEFAULT: "#ffffff", 2: "#f4f6f9", 3: "#e9edf2" },
        line: "#dbe2ea",
        ink: "#0b1c2e",
        muted: "#57697c",
        ok: "#1b7f4b",
        warn: "#b26a00",
        bad: "#b3261e",
      },
      fontFamily: {
        // English letters and numbers in Poppins; Arabic falls through to IBM Plex Sans Arabic.
        sans: ['"Poppins"', '"IBM Plex Sans Arabic"', '"Segoe UI"', "Tahoma", "Arial", "sans-serif"],
      },
      borderRadius: { DEFAULT: "3px", sm: "2px" },
    },
  },
  plugins: [],
} satisfies Config;
