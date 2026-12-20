/**
 * Tailwind + DaisyUI (the project's UI kit — see DEVELOPMENT_PLAN.md).
 * Custom "blood" theme: a red palette matching the blood-donation domain.
 */
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx}', './components/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        /* Named brand surfaces — the one dark used by the footer and the
           contact info card (warm near-black that belongs to the red brand). */
        ink: {
          DEFAULT: '#160b0d',
          content: '#f6e7e9',
        },
      },
    },
  },
  plugins: [require('daisyui')],
  daisyui: {
    logs: false,
    themes: [
      {
        blood: {
          primary: '#b91c1c',
          'primary-content': '#ffffff',
          secondary: '#7f1d1d',
          'secondary-content': '#ffffff',
          accent: '#f87171',
          'accent-content': '#450a0a',
          neutral: '#1f2937',
          'neutral-content': '#f9fafb',
          'base-100': '#ffffff',
          'base-200': '#f5f5f5',
          'base-300': '#e5e5e5',
          'base-content': '#111827',
          info: '#2563eb',
          'info-content': '#ffffff',
          success: '#15803d',
          'success-content': '#ffffff',
          warning: '#b45309',
          'warning-content': '#ffffff',
          error: '#dc2626',
          'error-content': '#ffffff',
        },
      },
    ],
  },
};
