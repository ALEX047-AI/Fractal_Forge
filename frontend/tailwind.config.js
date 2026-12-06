/** @type {import('tailwindcss').Config} */
const ff = (name) => `rgb(var(--ff-${name}) / <alpha-value>)`;

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: ['"Space Grotesk"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'Consolas', 'Menlo', 'monospace']
      },
      colors: {
        ff: {
          bg: ff('bg'),
          work: ff('work'),
          panel: ff('panel'),
          raise: ff('raise'),
          ink: ff('ink'),
          dim: ff('dim'),
          mute: ff('mute'),
          line: ff('line'),
          accent: ff('accent'),
          cyan: ff('cyan'),
          ok: ff('ok'),
          warn: ff('warn'),
          err: ff('err')
        }
      },
      opacity: { 12: '0.12', 15: '0.15', 45: '0.45', 85: '0.85' }
    }
  },
  plugins: []
};
