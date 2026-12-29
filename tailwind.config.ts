import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-jakarta)", "Plus Jakarta Sans", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains)", "JetBrains Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        porcelain: "#F3F4F8",
        titanium: {
          900: "#11151C",
          800: "#1A202C",
          700: "#262E3D",
        },
      },
      boxShadow: {
        bento:
          "0 1px 0 0 rgba(255,255,255,0.95) inset, 0 2px 6px -1px rgba(15,23,42,0.03), 0 14px 32px -18px rgba(15,23,42,0.12)",
        "bento-hover":
          "0 1px 0 0 rgba(255,255,255,1) inset, 0 4px 12px -2px rgba(15,23,42,0.05), 0 20px 42px -18px rgba(15,23,42,0.16)",
        wallet:
          "0 1px 0 0 rgba(255,255,255,0.14) inset, 0 20px 46px -20px rgba(15,23,42,0.55)",
        pill: "0 2px 10px -2px rgba(15,23,42,0.08), 0 1px 0 0 rgba(255,255,255,0.9) inset",
        float:
          "0 14px 34px -10px rgba(15,23,42,0.34), 0 2px 6px -1px rgba(15,23,42,0.12)",
      },
      keyframes: {
        "pop-in": {
          "0%": { opacity: "0", transform: "translateY(8px) scale(0.985)" },
          "100%": { opacity: "1", transform: "translateY(0) scale(1)" },
        },
      },
      animation: {
        "pop-in": "pop-in 260ms cubic-bezier(0.22, 1, 0.36, 1) both",
      },
    },
  },
  plugins: [],
};

export default config;
