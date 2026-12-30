import { STORAGE_KEYS, showToast } from './state.js';

export function applyTheme(mode) {
  const prefersDark =
    window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const effective = mode === 'system' ? (prefersDark ? 'dark' : 'light') : mode;
  document.documentElement.setAttribute('data-theme', effective);

  const meta = document.getElementById('themeColorMeta');
  if (meta) {
    meta.setAttribute('content', effective === 'dark' ? '#141B24' : '#FAF9F6');
  }

  const labels = { light: '暖纸亮色', dark: '深邃暗色', system: '跟随系统' };
  const lbl = document.getElementById('themeCurrentLabel');
  if (lbl) lbl.textContent = labels[mode] || '暖纸亮色';

  const map = {
    light: 'themeBtnLight',
    dark: 'themeBtnDark',
    system: 'themeBtnSystem',
  };
  Object.entries(map).forEach(([k, id]) => {
    const btn = document.getElementById(id);
    if (btn) btn.classList.toggle('active', k === mode);
  });
}

export function setThemeMode(mode) {
  localStorage.setItem(STORAGE_KEYS.theme, mode);
  applyTheme(mode);
  const names = { light: '暖纸亮色', dark: '深邃暗色', system: '跟随系统' };
  showToast(`已切换为「${names[mode]}」`, 'success');
}

export function initTheme() {
  applyTheme(localStorage.getItem(STORAGE_KEYS.theme) || 'light');
  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if ((localStorage.getItem(STORAGE_KEYS.theme) || 'light') === 'system') {
        applyTheme('system');
      }
    });
  }
}
