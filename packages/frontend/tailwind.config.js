import colors from 'tailwindcss/colors.js';

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eff6ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          300: '#93c5fd',
          400: '#60a5fa',
          500: '#3b82f6',
          600: '#2563eb',
          700: '#1d4ed8',
          800: '#1e40af',
          900: '#0f2d62',
          950: '#0a1e40',
          DEFAULT: '#2563eb',
          light: '#38bdf8',
          soft: '#eff6ff',
          muted: '#dbeafe',
          border: '#bfdbfe',
          text: '#0f2d62',
        },
        madrasa: {
          navy: '#0F2D62',
          royal: '#2563EB',
          sky: '#38BDF8',
          soft: '#EFF6FF',
          white: '#FFFFFF',
          gold: '#F59E0B',
          DEFAULT: '#2563EB',
        },
        primary: {
          ...colors.blue,
          DEFAULT: '#2563eb',
        },
        accent: {
          ...colors.sky,
          DEFAULT: '#0ea5e9',
        },
        slate: {
          ...colors.slate,
          850: '#151e2e',
        }
      },
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'Roboto',
          'sans-serif'
        ],
      },
      boxShadow: {
        'theme-xs': '0px 1px 2px 0px rgba(16, 24, 40, 0.05)',
        'theme-sm': '0px 1px 3px 0px rgba(16, 24, 40, 0.1), 0px 1px 2px 0px rgba(16, 24, 40, 0.06)',
        'theme-md': '0px 4px 8px -2px rgba(16, 24, 40, 0.1), 0px 2px 4px -2px rgba(16, 24, 40, 0.06)',
        'theme-lg': '0px 12px 16px -4px rgba(16, 24, 40, 0.08), 0px 4px 6px -2px rgba(16, 24, 40, 0.03)',
      }
    },
  },
  plugins: [],
};
