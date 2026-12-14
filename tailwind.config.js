/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        forest: { 950: '#03180F', 900: '#062C22', 800: '#0A3D2F', 700: '#11523F', 600: '#1A6B53' },
        gold: { 300: '#EBD58A', 400: '#E0C35A', 500: '#D4AF37', 600: '#B8952A' },
        ivory: '#F7F5EF',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'Segoe UI', 'sans-serif'],
        display: ['"Playfair Display"', 'Georgia', 'serif'],
      },
      boxShadow: {
        glass: '0 8px 32px rgba(6,44,34,0.12), inset 0 1px 0 rgba(255,255,255,0.6)',
        gold: '0 0 0 2px #D4AF37, 0 8px 28px rgba(212,175,55,0.25)',
      },
    },
  },
  plugins: [],
};
