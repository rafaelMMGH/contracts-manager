/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/**/*.{js,jsx,ts,tsx}',
    './app/**/*.{js,jsx,ts,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', 'Lufga', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      fontWeight: {
        normal: '400',
        medium: '500',
        semibold: '600',
        bold: '700',
      },
      colors: {
        // Design system board: #3F5C48 / #727272 / #000000 / #FFFFFF
        // Brand ramp is variable-driven: olive forest on desktop,
        // cool glass blue on the mobile shell (< md). See globals.css.
        brand: Object.fromEntries(
          [50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map((k) => [
            k,
            `rgb(var(--brand-${k}) / <alpha-value>)`,
          ])
        ),
        slate: {
          50:  '#f8fafc',
          100: '#f1f5f9',
          200: '#e2e8f0',
          300: '#cbd5e1',
          400: '#94a3b8',
          500: '#727272',
          600: '#5c5c5c',
          700: '#404040',
          800: '#262626',
          900: '#0f0f0f',
          950: '#000000',
        },
        bg: 'rgb(var(--bg) / <alpha-value>)',
        surface: 'rgb(var(--surface) / <alpha-value>)',
        // Quiet tints: black in light, white in dark (hover fills, dividers, wells).
        shade: 'rgb(var(--shade) / <alpha-value>)',
        // shadcn semantic tokens (from :root in globals.css)
        background: 'var(--background)',
        foreground: 'var(--foreground)',
        card: {
          DEFAULT: 'var(--card)',
          foreground: 'var(--card-foreground)',
        },
        popover: {
          DEFAULT: 'var(--popover)',
          foreground: 'var(--popover-foreground)',
        },
        primary: {
          DEFAULT: 'var(--primary)',
          foreground: 'var(--primary-foreground)',
        },
        secondary: {
          DEFAULT: 'var(--secondary)',
          foreground: 'var(--secondary-foreground)',
        },
        muted: {
          DEFAULT: 'var(--muted)',
          foreground: 'var(--muted-foreground)',
        },
        accent: {
          DEFAULT: 'var(--accent)',
          foreground: 'var(--accent-foreground)',
        },
        destructive: {
          DEFAULT: 'var(--destructive)',
          foreground: 'var(--destructive-foreground, #ffffff)',
        },
        border: 'var(--border)',
        input: 'var(--input)',
        ring: 'var(--ring)',
        // App aliases (prefer brand-* for new UI)
        'accent-hover': 'rgb(var(--brand-600) / <alpha-value>)',
        'accent-light': 'rgb(var(--brand-50) / <alpha-value>)',
        'text-primary': 'rgb(var(--ink) / <alpha-value>)',
        'text-secondary': 'rgb(var(--ink-2) / <alpha-value>)',
        'text-muted': 'rgb(var(--ink-3) / <alpha-value>)',
        'status-ok': 'rgb(var(--brand-500) / <alpha-value>)',
        crit: 'rgb(var(--crit) / <alpha-value>)',
        warn: 'rgb(var(--warn) / <alpha-value>)',
        'warn-fill': 'rgb(var(--warn-fill) / <alpha-value>)',
        ok: 'rgb(var(--ok) / <alpha-value>)',
        'ok-fill': 'rgb(var(--ok-fill) / <alpha-value>)',
        'status-warn': '#b45309',
        'status-crit': '#b91c1c',
      },
      boxShadow: {
        card: '0 1px 3px 0 rgb(var(--tint) / 0.06), 0 1px 2px -1px rgba(0, 0, 0, 0.04)',
        'card-hover': '0 8px 24px 0 rgb(var(--tint) / 0.14)',
        brand: '0 4px 14px 0 rgb(var(--tint) / 0.28)',
      },
    },
  },
  plugins: [
    require('@tailwindcss/forms'),
  ],
}
