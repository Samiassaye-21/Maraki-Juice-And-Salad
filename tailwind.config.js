/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '"Noto Sans Ethiopic"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        canvas: '#FAFAFA',
        surface: '#FFFFFF',
        subtle: '#F4F4F5',
      }
    },
  },
  plugins: [],
}
