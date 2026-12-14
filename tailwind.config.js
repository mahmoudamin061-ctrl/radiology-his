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
      fontFamily: { sans: ['Manrope', 'system-ui', '-apple-system', "'Segoe UI'", 'Roboto', 'sans-serif'] },
      boxShadow: {
        card: '0 1px 2px rgba(10,22,40,.06), 0 8px 24px -12px rgba(10,22,40,.18)',
        lift: '0 2px 4px rgba(10,22,40,.08), 0 16px 36px -16px rgba(10,22,40,.28)',
        glow: '0 8px 24px -8px rgba(13,148,136,.55)',
      },
    },
  },
  plugins: [],
}
