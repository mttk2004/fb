/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        fb: {
          primary: '#973311',
          'primary-hover': '#7E2A0E',
          'primary-active': '#68220B',
          'primary-soft': 'rgba(151, 51, 17, 0.12)',
        },
        orbi: {
          oat: '#EFECE4',
          'oat-hover': '#E7E3D9',
          'oat-dark': '#2B2622',
          'oat-dark-hover': '#352F2A',
          ink: '#1F1B18',
          muted: '#574E47',
          sage: '#3C6753',
          'sage-deep': '#1E4634',
          'sage-soft': '#D8EDE1',
          'sky-soft': '#D6EFFA',
          'sky-ink': '#003547',
          'danger-soft': '#FFDAD6',
          'danger-ink': '#93000A',
        },
        surface: {
          light: '#FFFFFF',
          dark: '#211D1A',
        },
        main: {
          light: '#F7F5F0',
          dark: '#171412',
        },
        divider: {
          light: '#DDD6CB',
          dark: '#38312B',
        },
      },
      fontFamily: {
        sans: [
          'Commissioner',
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'Helvetica',
          'Arial',
          'sans-serif',
        ],
        display: [
          '"Bricolage Grotesque"',
          'Commissioner',
          'Inter',
          'sans-serif',
        ],
        mono: [
          '"Fira Code"',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'monospace',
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
        xs: '0 1px 2px rgba(31, 27, 24, 0.04)',
        card: '0 1px 2px rgba(31, 27, 24, 0.04)',
        popover: '0 8px 24px rgba(31, 27, 24, 0.10)',
        modal: '0 16px 40px rgba(31, 27, 24, 0.18)',
      },
    },
  },
  plugins: [],
};
