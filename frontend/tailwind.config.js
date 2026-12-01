export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#e8f3ff",
          100: "#cbe4ff",
          200: "#9bcbff",
          300: "#63aaff",
          400: "#3387ff",
          500: "#1a6ff0",
          600: "#0f57d6",
          700: "#0e45ac",
          800: "#123b89",
          900: "#14356f"
        }
      },
      boxShadow: {
        bubble: "0 1px 2px rgba(16, 24, 40, 0.12)",
        panel: "0 12px 40px rgba(16, 24, 40, 0.18)"
      },
      keyframes: {
        "fade-in": {
          from: { opacity: "0", transform: "translateY(4px)" },
          to: { opacity: "1", transform: "translateY(0)" }
        },
        pulseRing: {
          "0%, 100%": { transform: "scale(1)", opacity: "0.7" },
          "50%": { transform: "scale(1.12)", opacity: "0.25" }
        }
      },
      animation: {
        "fade-in": "fade-in 160ms ease-out",
        "pulse-ring": "pulseRing 1.8s ease-in-out infinite"
      }
    }
  },
  plugins: []
};
