/** @type {import('tailwindcss').Config} */
// Navy/teal identity matching the Phase 1 report. Tailwind's responsive
// utilities provide the Bootstrap-style responsive grid the spec asks for.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: { 950: '#060f1f', 900: '#0a1628', 800: '#0e1f38', 700: '#14304f', 600: '#1c4066' },
        sky2: { 200: '#bae6fd', 300: '#7dd3fc', 400: '#38bdf8' },
      },
      boxShadow: { card: '0 1px 3px rgba(10,22,40,.08), 0 4px 14px rgba(10,22,40,.06)' },
    },
  },
  plugins: [],
}
