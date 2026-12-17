/** @type {import('tailwindcss').Config} */
// Fourth design pass: calming blue hospital dashboard system.
// Ice-blue/lavender page foundation, white cards, primary blue -> cyan
// gradients, navy ink headings. Utility names (navy/teal/slate) stay
// remapped onto the blue system so every screen inherits it without
// content or behaviour changes. Accent tints (sky/teal/violet/pink) are
// reserved for small icon chips and chart series.
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: { 950: '#071a3d', 900: '#0b2a5b', 800: '#103a7a', 700: '#154a99', 600: '#1d5cb8' },
        teal: {
          50: '#eff6ff', 100: '#dbeafe', 200: '#bfdbfe', 300: '#93c5fd',
          400: '#38bdf8', 500: '#0ea5e9', 600: '#2563eb', 700: '#1d4ed8',
          800: '#1e40af', 900: '#1e3a8a',
        },
        slate: {
          50: '#f4f8ff', 100: '#e8f0fc', 200: '#d7e3f5', 300: '#b3c6e2',
          400: '#84a0c4', 500: '#5f7fa8', 600: '#47648c', 700: '#334e73',
          800: '#1f3a5f', 900: '#0f2a5c',
        },
        mint: { 50: '#ecfdf5', 100: '#d1fae5', 200: '#a7f3d0', 300: '#6ee7b7' },
        peach: { 100: '#fff1e6', 200: '#ffe0c7' },
        lilac: { 100: '#ede9fe', 200: '#ddd6fe' },
        sky2: { 100: '#e0f2fe', 200: '#bae6fd', 300: '#7dd3fc', 400: '#38bdf8' },
        ink: '#0f2a5c',
        ice: '#eef4ff',
        line: '#e3ecfa',
      },
      fontFamily: {
        display: ['"Space Grotesk"','Inter','sans-serif'],
        sans: ['Inter', 'system-ui', '-apple-system', "'Segoe UI'", 'Roboto', 'sans-serif'],
      },
      borderRadius: { '2xl': '1.125rem', '3xl': '1.5rem' },
      boxShadow: {
        /* neutral surfaces: soft slate shadow, never blue */
        card: '0 1px 2px rgba(15,23,42,.05), 0 8px 20px -16px rgba(15,23,42,.18)',
        lift: '0 2px 6px rgba(15,23,42,.06), 0 14px 28px -20px rgba(15,23,42,.24)',
        /* genuinely blue objects only, small and proportionate */
        glow: '0 4px 12px -6px rgba(37,99,235,.38), 0 0 8px -4px rgba(56,189,248,.28)',
        neon: '0 4px 10px -6px rgba(37,99,235,.34), 0 0 7px -3px rgba(56,189,248,.26)',
      },
      keyframes: {
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(14px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'grow-bar': { from: { transform: 'scaleY(0)' }, to: { transform: 'scaleY(1)' } },
        'grow-x': { from: { transform: 'scaleX(0)' }, to: { transform: 'scaleX(1)' } },
        pop: {
          '0%': { opacity: '0', transform: 'scale(.92)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        float: {
          '0%,100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-7px)' },
        },
      },
      animation: {
        'fade-up': 'fade-up .55s cubic-bezier(.22,1,.36,1) both',
        'grow-bar': 'grow-bar .85s cubic-bezier(.22,1,.36,1) both',
        'grow-x': 'grow-x .9s cubic-bezier(.22,1,.36,1) both',
        pop: 'pop .45s cubic-bezier(.22,1,.36,1) both',
        float: 'float 5s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
