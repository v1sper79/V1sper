import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#0B0E11", panel: "#12161C", line: "#1F2630",
        txt: "#E6EAF0", dim: "#8A94A6", up: "#16C784", down: "#EA3943", info: "#3B82F6",
      },
      fontFamily: { mono: ["JetBrains Mono", "ui-monospace", "monospace"] },
    },
  },
  plugins: [],
};
export default config;
