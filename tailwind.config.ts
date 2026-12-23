import type { Config } from "tailwindcss";

// The client's brand (docs/brand.md). Use these names in screens; never type hex codes there.
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { 900: "#03142a", DEFAULT: "#051e39", 800: "#072745", 700: "#0a2b4c", 600: "#0b335c", 500: "#16456f", 400: "#124a7c", 200: "#93a8bd", 50: "#eef3f9" },
        gold: { 700: "#a9741f", DEFAULT: "#d49836", hover: "#e2a744", light: "#f0c77a", 100: "#f6ead4", 50: "#fbf6ec" },
        paper: { DEFAULT: "#ffffff", 2: "#f4f6fa", 3: "#e9edf2" },
        line: "#e3e8ef",
        ink: "#0b1c2e",
        muted: "#5e6e80",
        ok: "#1b7f4b",
        warn: "#b26a00",
        bad: "#b3261e",
        // The map's colours (phase 8): points by installation, by kind, and one colour per feeder.
        map: { reg: "#2f6db3", enc: "#e07a5f", ok: "#1f9254", wait: "#d49836", back: "#c8372d", not: "#97a4b3", link: "#051e39", me: "#1a73e8", irr: "#ee8a1d" },
        feeder: { 0: "#2563a8", 1: "#0f8077", 2: "#b0701a", 3: "#7a4fb5", 4: "#c2410c", 5: "#4d7c0f", 6: "#be185d", 7: "#0e7490", 8: "#a16207", 9: "#6d28d9", 10: "#15803d", 11: "#b91c1c" },
      },
      fontFamily: {
        // English letters and numbers in Poppins; Arabic letters in Rudaw (its @font-face covers Arabic script only).
        sans: ['"Poppins"', '"Rudaw"', "system-ui", "sans-serif"],
      },
      borderRadius: { card: "20px", hero: "22px", tile: "14px", ctl: "12px" },
      boxShadow: {
        soft: "0 1px 2px rgba(5,30,57,.05), 0 1px 1px rgba(5,30,57,.03)",
        lift: "0 18px 34px -18px rgba(5,30,57,.35)",
        float: "0 14px 30px -12px rgba(5,30,57,.35)",
      },
    },
  },
  plugins: [],
} satisfies Config;
