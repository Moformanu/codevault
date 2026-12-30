/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono Variable"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        ink: {
          950: '#04050d',
          900: '#070912',
          850: '#0a0d1a',
          800: '#0e1222',
          700: '#151a30',
        },
        electric: {
          cyan: '#22d3ee',
          violet: '#8b5cf6',
          mint: '#34d399',
          rose: '#fb7185',
          amber: '#fbbf24',
          blue: '#60a5fa',
        },
      },
      boxShadow: {
        glass: '0 24px 70px -24px rgba(0,0,0,.75), inset 0 1px 0 0 rgba(255,255,255,.07)',
        'glow-cyan': '0 0 40px -8px rgba(34,211,238,.55)',
        'glow-violet': '0 0 44px -10px rgba(139,92,246,.6)',
        'glow-mint': '0 0 36px -8px rgba(52,211,153,.55)',
      },
      borderRadius: {
        '4xl': '2rem',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        'pulse-ring': {
          '0%': { boxShadow: '0 0 0 0 rgba(52,211,153,.45)' },
          '70%': { boxShadow: '0 0 0 14px rgba(52,211,153,0)' },
          '100%': { boxShadow: '0 0 0 0 rgba(52,211,153,0)' },
        },
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
      },
      animation: {
        float: 'float 7s ease-in-out infinite',
        'pulse-ring': 'pulse-ring .7s ease-out',
      },
    },
  },
  plugins: [],
};
