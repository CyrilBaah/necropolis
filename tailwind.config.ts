import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Necropolis design palette — spooky-design.md
        "near-black":    "#0d0f12",
        "fog-gray":      "#1e2229",
        "moonlight":     "#7ba7c2",
        "lantern":       "#c97c2e",
        "sickly-green":  "#5aad5a",
        "muted":         "#8a9099",
      },
      fontFamily: {
        display: ["Cinzel", "Georgia", "serif"],
        body:    ["Inter", "system-ui", "sans-serif"],
      },
      keyframes: {
        // Fog drift is handled by Framer Motion, but we keep this for
        // any fallback static usage.
        "fog-drift": {
          "0%, 100%": { transform: "translateX(0%)" },
          "50%":      { transform: "translateX(8%)" },
        },
      },
      animation: {
        "fog-drift": "fog-drift 30s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
