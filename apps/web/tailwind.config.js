/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Manrope', 'ui-sans-serif', 'system-ui']
      },
      colors: {
        canvas: '#f5f4ef',
        ink: '#171717',
        leaf: '#0f7c59',
        mint: '#dff3ea',
        panel: '#fbfaf7'
      },
      boxShadow: {
        panel: '0 24px 80px rgba(21, 31, 24, 0.08)'
      },
      keyframes: {
        rise: {
          '0%': { opacity: 0, transform: 'translateY(18px)' },
          '100%': { opacity: 1, transform: 'translateY(0)' }
        }
      },
      animation: {
        rise: 'rise 0.55s ease forwards'
      }
    }
  },
  plugins: []
};