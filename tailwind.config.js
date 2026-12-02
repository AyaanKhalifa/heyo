/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        heyo: {
          canvas: '#FAF7F2',
          surface: '#FFFFFF',
          sand: '#F3EDE3',
          sandDark: '#E6DDD0',
          ink: '#1C1917',
          muted: '#6B645C',
          coral: '#E85D3F',
          coralHover: '#D14B2E',
          coralSoft: '#FCEAE5',
          sage: '#2E6F52',
          sageSoft: '#E5F2EC',
          amber: '#E5A93B',
          amberSoft: '#FDF4E1',
          border: '#E8E0D5',
        },
      },
      fontFamily: {
        display: ['Fraunces', 'Georgia', 'serif'],
        sans: ['Plus Jakarta Sans', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        soft: '0 10px 30px -10px rgba(28, 25, 23, 0.08)',
        card: '0 4px 20px -4px rgba(28, 25, 23, 0.06)',
        float: '0 20px 45px -15px rgba(28, 25, 23, 0.14)',
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
      },
    },
  },
  plugins: [],
};
