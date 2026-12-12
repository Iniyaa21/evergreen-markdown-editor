/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        main: "var(--bg-main)",
        surface: "var(--bg-secondary)",
        editor: "var(--bg-editor)",
        ink: "var(--text-primary)",
        muted: "var(--text-secondary)",
        accent: "var(--accent-red)",
        evergreen: "var(--accent-green)",
        line: "var(--border)",
      },
      fontFamily: {
        ui: "var(--font-ui)",
        editor: "var(--font-editor)",
        preview: "var(--font-preview)",
      },
      borderRadius: {
        xl2: "0.75rem",
      },
      transitionTimingFunction: {
        gentle: "cubic-bezier(0.22, 0.61, 0.36, 1)",
      },
      keyframes: {
        twinkle: {
          "0%, 100%": { opacity: "0.25" },
          "50%": { opacity: "0.7" },
        },
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "rise-in": {
          from: { opacity: "0", transform: "translateY(6px) scale(0.99)" },
          to: { opacity: "1", transform: "translateY(0) scale(1)" },
        },
      },
      animation: {
        twinkle: "twinkle 6s ease-in-out infinite",
        "fade-in": "fade-in 220ms ease-out both",
        "rise-in": "rise-in 240ms cubic-bezier(0.22, 0.61, 0.36, 1) both",
      },
    },
  },
  plugins: [],
};
