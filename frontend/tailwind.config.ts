import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: '#2563EB', dark: '#1D4ED8', soft: '#EFF6FF' },
        secondary: '#0F172A',
        success: { DEFAULT: '#16A34A', soft: '#F0FDF4' },
        surface: '#F8FAFC',
        ink: '#1E293B',
        muted: '#64748B',
        line: '#E2E8F0',
      },
      borderRadius: { xl: '0.875rem', '2xl': '1.125rem' },
      boxShadow: { card: '0 1px 2px rgba(15,23,42,0.05), 0 1px 3px rgba(15,23,42,0.06)' },
    },
  },
  plugins: [],
};

export default config;
