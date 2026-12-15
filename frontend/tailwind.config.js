/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'Segoe UI', 'system-ui', 'sans-serif'],
        sans: ['"Instrument Sans"', 'Segoe UI', 'system-ui', 'sans-serif'],
      },
      colors: {
        kairo: {
          bg: '#F4F8FD',
          bg2: '#E8F2FC',
          navy: '#07152E',
          muted: '#475D7D',
          blue: '#0062E6',
          royal: '#1E40AF',
          sun: '#0070F3',
          cyan: '#00B4D8',
          sky: '#0EC5F3',
        },
      },
      boxShadow: {
        kairo: '0 4px 20px -2px rgba(0, 60, 160, 0.08)',
        'kairo-lg': '0 12px 32px -6px rgba(0, 82, 204, 0.16)',
        'kairo-btn': '0 6px 20px -4px rgba(0, 102, 255, 0.45)',
      },
    },
  },
  plugins: [],
};
