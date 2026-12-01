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
          50: "#F7F5FC",
          100: "#EDE9F8",
          200: "#D7CFF2",
          500: "#7E67D8",
          600: "#6348C4",
          700: "#4F36A8",
          pink: "#E82A73",
        },
      },
    },
  },
  plugins: [],
};

export default config;
