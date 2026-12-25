/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Agri Estate quotation palette: deep olive-forest panels with tan-gold accents
        forest: { 950: '#161D14', 900: '#2A3526', 800: '#354331', 700: '#4F6B47', 600: '#5F7A5A' },
        gold: { 300: '#E8D3A8', 400: '#D8B98A', 500: '#C9A46A', 600: '#A9834E' },
        ivory: '#F6F2E8',
      },
      fontFamily: {
        sans: ['Inter', '"Inter Stand-in"', 'system-ui', 'Segoe UI', 'sans-serif'],
        display: ['"Playfair Display"', '"Playfair Stand-in"', 'Georgia', 'serif'],
      },
      boxShadow: {
        glass: '0 8px 32px rgba(6,44,34,0.12), inset 0 1px 0 rgba(255,255,255,0.6)',
        gold: '0 0 0 2px #C9A46A, 0 8px 28px rgba(201,164,106,0.28)',
      },
    },
  },
  plugins: [],
};
