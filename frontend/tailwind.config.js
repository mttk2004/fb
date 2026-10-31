/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        fb: {
          primary: '#1877F2',
          'primary-hover': '#166FE5',
          'primary-active': '#0E5ECE',
          'primary-soft': 'rgba(24, 119, 242, 0.1)',
        },
        surface: {
          light: '#FFFFFF',
          dark: '#242526',
        },
        main: {
          light: '#F0F2F5',
          dark: '#18191A',
        },
        divider: {
          light: '#CED0D4',
          dark: '#393A3B',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'Helvetica',
          'Arial',
          'sans-serif',
        ],
      },
      fontSize: {
        'micro': ['10px', { lineHeight: '14px', letterSpacing: '0.01em' }],
        'caption': ['11px', { lineHeight: '16px' }],
        'body-sm': ['12px', { lineHeight: '16px' }],
        'body': ['14px', { lineHeight: '20px' }],
        'subhead': ['15px', { lineHeight: '22px' }],
        'title': ['18px', { lineHeight: '24px' }],
        'headline': ['24px', { lineHeight: '32px' }],
        'display': ['30px', { lineHeight: '36px' }],
      },
      boxShadow: {
        card: '0 1px 2px rgba(0, 0, 0, 0.1)',
        popover: '0 4px 12px rgba(0, 0, 0, 0.15)',
        modal: '0 8px 24px rgba(0, 0, 0, 0.2)',
      },
    },
  },
  plugins: [],
};
