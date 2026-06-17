/** @type {import('tailwindcss').Config} */

export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    container: {
      center: true,
    },
    extend: {
      colors: {
        archaeo: {
          bg: "#0F172A",
          bgDark: "#0A0F1E",
          panel: "rgba(15, 23, 42, 0.85)",
          bronze: "#B8860B",
          bronzeLight: "#D4AF37",
          bronzeDark: "#8B6508",
          terracotta: "#CB6D4F",
          parchment: "#F5E6C8",
          ink: "#1E293B",
        },
      },
      fontFamily: {
        cinzel: ['"Cinzel"', 'serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      boxShadow: {
        'bronze-glow': '0 0 20px rgba(184, 134, 11, 0.35)',
        'bronze-glow-lg': '0 0 40px rgba(184, 134, 11, 0.5)',
        'panel': '0 4px 30px rgba(0, 0, 0, 0.4)',
      },
      backgroundImage: {
        'bronze-gradient': 'linear-gradient(135deg, #D4AF37 0%, #B8860B 50%, #8B6508 100%)',
        'panel-gradient': 'linear-gradient(180deg, rgba(15,23,42,0.95) 0%, rgba(10,15,30,0.95) 100%)',
      },
      animation: {
        'pulse-bronze': 'pulse-bronze 2s infinite',
        'snap-ripple': 'snap-ripple 0.8s ease-out forwards',
        'float': 'float 3s ease-in-out infinite',
      },
      keyframes: {
        'pulse-bronze': {
          '0%, 100%': { boxShadow: '0 0 0 0 rgba(184, 134, 11, 0.7)' },
          '50%': { boxShadow: '0 0 0 10px rgba(184, 134, 11, 0)' },
        },
        'snap-ripple': {
          '0%': { transform: 'scale(0.8)', opacity: '0.8' },
          '100%': { transform: 'scale(2)', opacity: '0' },
        },
        'float': {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-6px)' },
        },
      },
    },
  },
  plugins: [],
};
