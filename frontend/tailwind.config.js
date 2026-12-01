/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Funda brand palette
        funda: {
          50:  '#eef4fb',
          100: '#d6e6f5',
          200: '#adcceb',
          300: '#7aadd8',
          400: '#4d8ec5',
          500: '#2a71ac',
          600: '#1a5a94',
          700: '#1a3c5e',  // primary dark navy
          800: '#162f4a',
          900: '#0d1f33',
        },
        gold: {
          400: '#f5c842',
          500: '#e6b800',
          600: '#c9a200',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Poppins', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 2px 12px 0 rgba(26,60,94,0.08)',
        'card-hover': '0 8px 24px 0 rgba(26,60,94,0.14)',
      },
    },
  },
  plugins: [],
};
