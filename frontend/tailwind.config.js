/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace']
      },
      colors: {
        kasr: {
          navy: '#0F172A',
          slate: '#1E293B',
          teal: '#0D9488',
          tealDark: '#0F766E',
          mint: '#CCFBF1'
        }
      }
    }
  },
  plugins: []
};
