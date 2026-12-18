/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./components/**/*.{js,vue,ts}",
    "./layouts/**/*.vue",
    "./pages/**/*.vue",
    "./plugins/**/*.{js,ts}",
    "./app.vue",
    "./error.vue",
  ],
  theme: {
    extend: {
      colors: {
        'crm-bg': '#F4F6FA',
        'crm-surface': '#FFFFFF',
        'crm-raised': '#F8FAFC',
        'crm-border': '#E2E8F0',
        'crm-border-strong': '#CBD5E1',
        'crm-accent': '#6366F1',
        'crm-accent-hover': '#4F46E5',
        'crm-success': '#10B981',
        'crm-warning': '#F59E0B',
        'crm-danger': '#EF4444',
        'crm-info': '#3B82F6',
        'crm-text': '#0F172A',
        'crm-text-secondary': '#475569',
        'crm-muted': '#94A3B8',
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
      },
      boxShadow: {
        'card': '0 1px 3px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04)',
        'dropdown': '0 4px 16px rgba(0,0,0,0.08)',
        'modal': '0 8px 32px rgba(0,0,0,0.10)',
      },
      fontSize: {
        'xs': '11px',
        'sm': '13px',
        'base': '15px',
        'lg': '18px',
        'xl': '20px',
      }
    },
  },
  plugins: [],
}
