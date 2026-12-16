/** @type {import('tailwindcss').Config} */
// Mint/teal CRM-style identity: pale mint canvas, white rounded cards,
// soft teal-grey borders/shadows and deep teal-ink headings. Tailwind's
// responsive utilities provide the Bootstrap-style responsive grid the
// spec asks for. Existing colour utility names (navy/teal/slate) are
// remapped onto this palette so every screen inherits the theme without
// changing any content, buttons or behaviour.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Deep teal-ink scale (formerly navy) for headings/gradients.
        navy: { 950: '#06302c', 900: '#093f3a', 800: '#0c4f49', 700: '#0f665d', 600: '#147a70' },
        // Reference teal scale: mint tints through to deep teal.
        teal: {
          50: '#eef8f5', 100: '#d9f0ea', 200: '#b7e4da', 300: '#8ad2c4',
          400: '#4fb8a8', 500: '#159a8c', 600: '#0b8578', 700: '#087065',
          800: '#0a5951', 900: '#0c453f',
        },
        // Warm grey-teal neutrals (formerly blue-slate).
        slate: {
          50: '#f4f8f7', 100: '#e8f0ee', 200: '#dbe7e3', 300: '#c3d4cf',
          400: '#93a8a2', 500: '#6f8580', 600: '#526a65', 700: '#3d534e',
          800: '#263d38', 900: '#17312c',
        },
        mint: { 50: '#f2faf8', 100: '#e3f4f0', 200: '#c9eee7', 300: '#a5e0d4' },
        ink: '#17312c',
        sky2: { 200: '#b7e4da', 300: '#8ad2c4', 400: '#4fb8a8' },
      },
      fontFamily: { sans: ['Inter', 'Manrope', 'system-ui', '-apple-system', "'Segoe UI'", 'Roboto', 'sans-serif'] },
      borderRadius: { '2xl': '1.25rem', '3xl': '1.75rem' },
      boxShadow: {
        card: '0 1px 2px rgba(23,49,44,.04), 0 12px 32px -16px rgba(23,77,70,.18)',
        lift: '0 2px 6px rgba(23,49,44,.06), 0 24px 44px -20px rgba(23,77,70,.28)',
        glow: '0 10px 24px -10px rgba(21,154,140,.55)',
      },
    },
  },
  plugins: [],
}
