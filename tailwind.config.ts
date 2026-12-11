import type { Config } from 'tailwindcss';

// Les couleurs pointent vers les variables CSS de src/styles/tokens.css (thèmes × modes clair / sombre, src/styles/themes).
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['selector', '[data-mode="sombre"]'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'Segoe UI', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'Consolas', 'monospace'],
      },
      colors: {
        bg: 'var(--bg)',
        surface: 'var(--surface)',
        line: 'var(--line)',
        ink: 'var(--ink)',
        muted: 'var(--muted)',
        accent: 'var(--accent)',
        side: 'var(--side)',
        'side-ink': 'var(--side-ink)',
        'on-accent': 'var(--on-accent)',
        field: 'var(--field)',
        positive: 'var(--positive)',
        negative: 'var(--negative)',
      },
      borderRadius: { card: 'var(--radius-surface)' },
    },
  },
  plugins: [],
} satisfies Config;
