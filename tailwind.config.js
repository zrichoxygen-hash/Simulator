/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        background: '#111827',
        panel: '#1F2937',
        'panel-border': '#374151',
        text: '#F3F4F6',
        secondary: '#9CA3AF',
        accent: '#22D3EE',
        validation: '#10B981',
        'active-bg': '#164E63'
      }
    }
  },
  plugins: []
};
