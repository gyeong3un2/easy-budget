/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: { extend: { boxShadow: { card: "var(--card-sh)" } } },
  plugins: [],
};
