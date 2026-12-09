/** @type {import('tailwindcss').Config} */
import animatePlugin from "tailwindcss-animate";

export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        main: 'var(--bg-main)',
        card: 'var(--bg-card)',
        muted: 'var(--text-muted)',
        'text-main': 'var(--text-main)',
        'border-main': 'var(--border-main)',
        brand: {
          primary: '#321078',
          secondary: '#7138E8',
          lavender: '#F8F7FF',
        },
      },
      borderRadius: {
        'saas': '16px',
        'saas-lg': '18px',
      },
    },
  },
  plugins: [animatePlugin],
}

