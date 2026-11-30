/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter"', '"Segoe UI Variable"', '"Segoe UI"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"Cascadia Code"', '"Consolas"', 'monospace'],
      },
      colors: {
        velt: {
          dark: '#121214',
          surface: '#18181b',
          elevated: '#1f1f24',
          border: '#27272c',
          accent: '#6366f1',
        },
      },
    },
  },
  plugins: [],
};
