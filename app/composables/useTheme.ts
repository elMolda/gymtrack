export function useTheme() {
  const theme = useState<'light' | 'dark'>('theme', () => 'dark')

  function apply(next: 'light' | 'dark') {
    theme.value = next
    if (import.meta.client) {
      const html = document.documentElement
      if (next === 'light') html.setAttribute('data-theme', 'light')
      else html.removeAttribute('data-theme')
      localStorage.setItem('gt_theme', next)
      const meta = document.getElementById('meta-theme')
      if (meta) meta.setAttribute('content', next === 'light' ? '#f8fafc' : '#0a0f1a')
    }
  }

  function toggle() {
    apply(theme.value === 'light' ? 'dark' : 'light')
  }

  function init() {
    if (!import.meta.client) return
    const saved = localStorage.getItem('gt_theme')
    apply(saved === 'light' ? 'light' : 'dark')
  }

  return { theme, toggle, init, apply }
}
