/** @type {import('tailwindcss').Config} */
// Second design pass, drawn from the team's references: warm off-white
// canvas, ink headings, one deep teal primary, restrained pastel tints
// (mint / peach / lilac / sky) used only on stat cards. Existing colour
// utility names (navy/teal/slate) are remapped so every screen inherits
// the palette without changing content or behaviour.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: { 950: '#0d1715', 900: '#14201e', 800: '#1c2f2b', 700: '#27423c', 600: '#33544c' },
        teal: {
          50: '#eef6f3', 100: '#dcefe8', 200: '#b9ded2', 300: '#8cc6b6',
          400: '#4da893', 500: '#1d8a7a', 600: '#0e7c7b', 700: '#0b6664',
          800: '#0a5250', 900: '#0a3f3e',
        },
        slate: {
          50: '#f6f7f4', 100: '#eceee8', 200: '#dde1d8', 300: '#c3c9bd',
          400: '#98a193', 500: '#717c6f', 600: '#556154', 700: '#3f4a3f',
          800: '#2a332b', 900: '#14201e',
        },
        mint: { 50: '#f2f8f5', 100: '#e4f2ec', 200: '#c9e6da', 300: '#a5d3c0' },
        peach: { 100: '#fbe9dc', 200: '#f6d7bf' },
        lilac: { 100: '#eae7f7', 200: '#d8d1ef' },
        sky2: { 100: '#e1eef7', 200: '#c6deed', 300: '#9fc6dd', 400: '#6fa8c4' },
        ink: '#14201e',
        paper: '#f6f7f4',
      },
      fontFamily: { sans: ['Inter', 'system-ui', '-apple-system', "'Segoe UI'", 'Roboto', 'sans-serif'] },
      borderRadius: { '2xl': '1.125rem', '3xl': '1.5rem' },
      boxShadow: {
        card: '0 1px 2px rgba(20,32,30,.04), 0 10px 28px -18px rgba(20,32,30,.22)',
        lift: '0 2px 6px rgba(20,32,30,.06), 0 22px 40px -22px rgba(20,32,30,.3)',
        glow: '0 8px 20px -10px rgba(20,32,30,.45)',
      },
    },
  },
  plugins: [],
}
