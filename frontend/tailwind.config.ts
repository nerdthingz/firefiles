import type { Config } from "tailwindcss";

const config: Config = {
  // Class-based dark mode so users can toggle Light/Dark cleanly in the navbar
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        fireflies: {
          50: "#F7F3FF",
          100: "#EDE4FF",
          200: "#D7C5FF",
          500: "#8B46FF",
          600: "#7133F5",
          700: "#5A22D4",
          pink: "#E82A73",
        },
      },
    },
  },
  plugins: [],
};

export default config;
