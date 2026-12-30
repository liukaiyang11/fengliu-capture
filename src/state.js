export const STORAGE_KEYS = {
  repo: 'fengliu_capture_repo',
  token: 'fengliu_capture_token',
  outbox: 'fengliu_capture_outbox_v2',
  theme: 'fengliu_capture_theme',
  tab: 'fengliu_capture_tab',
  qfilter: 'fengliu_capture_qfilter',
  xCache: 'fengliu_capture_x_cache_v1',
};

export function getRepoConfig() {
  return {
    repo: (localStorage.getItem(STORAGE_KEYS.repo) || '').trim(),
    token: (localStorage.getItem(STORAGE_KEYS.token) || '').trim(),
  };
}

export function saveRepoConfig(repo, token) {
  localStorage.setItem(STORAGE_KEYS.repo, repo.trim());
  localStorage.setItem(STORAGE_KEYS.token, token.trim());
}

export function getOutbox() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.outbox) || '[]');
  } catch {
    return [];
  }
}

export function saveOutbox(items) {
  localStorage.setItem(STORAGE_KEYS.outbox, JSON.stringify(items));
}

export function getXCache() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.xCache) || '{}');
  } catch {
    return {};
  }
}

export function setXCacheEntry(tweetId, entry) {
  const cache = getXCache();
  cache[tweetId] = entry;
  // 最多保留最近 60 条解析缓存
  const keys = Object.keys(cache);
  if (keys.length > 60) {
    delete cache[keys[0]];
  }
  localStorage.setItem(STORAGE_KEYS.xCache, JSON.stringify(cache));
}

let toastTimer = null;
export function showToast(msg, kind = '') {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.className = 'toast' + (kind ? ' ' + kind : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
}

export function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
