/** @type {import('tailwindcss').Config} */
// Third design pass (2025-2026): "clinical darkroom meets editorial print".
// Pinterest Palette 2026 anchors — Cool Blue #D7EFFF, Jade #AEB8A0,
// Plum Noir #351E28 (ink/footer), Wasabi #E9F056 (tiny accent only),
// Persimmon #FF5C34 (alerts/critical only) — over warm paper, with a deep
// teal-jade primary. Utility names (navy/teal/slate) stay remapped so every
// screen inherits the system without content or behaviour changes.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: { 950: '#101315', 900: '#161b1d', 800: '#1e2628', 700: '#2a3537', 600: '#39474a' },
        teal: {
          50: '#edf5f1', 100: '#d9eae2', 200: '#b5d5c6', 300: '#86b8a3',
          400: '#4f9780', 500: '#247a68', 600: '#0f6a5c', 700: '#0c564c',
          800: '#0a453e', 900: '#083631',
        },
        slate: {
          50: '#f4f1ea', 100: '#ebe7dc', 200: '#ddd7c8', 300: '#c2baa6',
          400: '#9a927c', 500: '#76705e', 600: '#5b5648', 700: '#444136',
          800: '#2e2b24', 900: '#211a1e',
        },
        mint: { 50: '#f0f6f2', 100: '#e0eee6', 200: '#c2ddcf', 300: '#9cc6b1' },
        peach: { 100: '#f3ead9', 200: '#e8dcc0' },
        lilac: { 100: '#ece7ea', 200: '#d9cfd4' },
        sky2: { 100: '#d7efff', 200: '#b9defc', 300: '#8fc6f2', 400: '#5ea3d8' },
        ink: '#211a1e',
        paper: '#f4f1ea',
        coolblue: '#d7efff',
        jade: { light: '#dde3d2', DEFAULT: '#aeb8a0', deep: '#7d8a6d' },
        plum: '#351e28',
        wasabi: '#e9f056',
        persimmon: '#ff5c34',
        darkroom: '#14181a',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', "'Segoe UI'", 'Roboto', 'sans-serif'],
        serif: ["'Instrument Serif'", 'Georgia', 'serif'],
        mono: ["'IBM Plex Mono'", 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      borderRadius: { '2xl': '1.125rem', '3xl': '1.5rem' },
      boxShadow: {
        card: '0 1px 2px rgba(33,26,30,.05), 0 14px 30px -22px rgba(33,26,30,.28)',
        lift: '0 2px 6px rgba(33,26,30,.07), 0 26px 44px -24px rgba(33,26,30,.36)',
        glow: '0 10px 22px -12px rgba(15,106,92,.55)',
      },
      keyframes: {
        marquee: { from: { transform: 'translateX(0)' }, to: { transform: 'translateX(-50%)' } },
        'line-up': { from: { transform: 'translateY(110%)' }, to: { transform: 'translateY(0)' } },
        'grow-bar': { from: { transform: 'scaleY(0)' }, to: { transform: 'scaleY(1)' } },
        'grow-x': { from: { transform: 'scaleX(0)' }, to: { transform: 'scaleX(1)' } },
      },
      animation: {
        marquee: 'marquee 36s linear infinite',
        'line-up': 'line-up .9s cubic-bezier(.22,1,.36,1) both',
        'grow-bar': 'grow-bar .9s cubic-bezier(.22,1,.36,1) both',
        'grow-x': 'grow-x .9s cubic-bezier(.22,1,.36,1) both',
      },
    },
  },
  plugins: [],
}
