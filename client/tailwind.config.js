/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        background: '#050505',
        foreground: '#f5f5f5',
        surface: {
          base: '#050505',
          raised: '#0d0d0d',
          overlay: '#141414',
        },
        border: '#1f2937',
        input: '#1f2937',
        muted: {
          DEFAULT: '#121212',
          foreground: '#9ca3af',
        },
        primary: {
          DEFAULT: '#0066cc',
          foreground: '#ffffff',
        },
        secondary: {
          DEFAULT: '#1f2937',
          foreground: '#e5e7eb',
        },
        destructive: {
          DEFAULT: '#ef4444',
          foreground: '#fee2e2',
        },
        accent: {
          DEFAULT: '#0066cc',
          foreground: '#ffffff',
        },
        ring: '#0071e3',
        park: {
          navy: '#1d1d1f',
          blue: '#0066cc',
          mint: '#0066cc',
          sky: '#2997ff',
        },
        blue: {
          50: '#f5f5f7', 100: '#e8e8ed', 200: '#d2d2d7', 300: '#b0b0b5',
          400: '#2997ff', 500: '#0071e3', 600: '#0066cc', 700: '#0055aa',
          800: '#00458a', 900: '#00366b', 950: '#00244a',
        },
        sky: {
          50: '#f5f5f7', 100: '#e8e8ed', 200: '#d2d2d7', 300: '#b0b0b5',
          400: '#2997ff', 500: '#0071e3', 600: '#0066cc', 700: '#0066cc',
          800: '#004a99', 900: '#00366b', 950: '#00244a',
        },
        indigo: {
          50: '#f5f5f7', 100: '#e8e8ed', 200: '#d2d2d7', 300: '#b0b0b5',
          400: '#2997ff', 500: '#0071e3', 600: '#0066cc', 700: '#0055aa',
          800: '#00458a', 900: '#00366b', 950: '#00244a',
        },
        slate: {
          50: '#f5f5f7', 100: '#ececf0', 200: '#d2d2d7', 300: '#b0b0b5',
          400: '#7a7a7e', 500: '#626267', 600: '#515154', 700: '#333336',
          800: '#242426', 900: '#1d1d1f', 950: '#101012',
        },
        'dark-bg': '#050505',
        'dark-card': '#0d0d0d',
      },
      borderRadius: {
        lg: '0.875rem',
        xl: '1.25rem',
        '2xl': '1.75rem',
      },
      boxShadow: {
        subtle: '0 10px 40px rgba(8, 112, 184, 0.12)',
        card: '0 18px 60px rgba(0, 0, 0, 0.4)',
      },
      backdropBlur: {
        xs: '2px',
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', 'system-ui', 'Segoe UI', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

