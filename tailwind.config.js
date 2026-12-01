/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: '#05101f',
          light: '#081829',
          card: '#0c1f36',
          border: 'rgba(255, 255, 255, 0.09)',
        },
        gold: {
          DEFAULT: '#f7a928',
          light: '#ffd166',
          dim: 'rgba(247, 169, 40, 0.16)',
        },
        cream: '#f0eee8',
        dim: '#8a9bb5',
      },
      fontFamily: {
        sans: ['"DM Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"Space Mono"', 'monospace'],
        display: ['"Bebas Neue"', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 30px rgba(247, 169, 40, 0.18)',
        card: '0 12px 40px rgba(0, 0, 0, 0.35)',
      },
    },
  },
  plugins: [],
};
