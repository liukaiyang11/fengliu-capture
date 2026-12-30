import { STORAGE_KEYS } from './state.js';
import { initTheme, setThemeMode } from './theme.js';
import { toggleVoice } from './voice.js';
import {
  onLinkInput,
  pasteFromClipboard,
  setIdeaKind,
  submitIdeaCapture,
  submitLinkCapture,
  switchCaptureMode,
} from './views/capture.js';
import {
  closeDetailSheet,
  closeEditSheet,
  loadQueue,
  refreshPendingBadgeOnly,
  saveEditSheet,
  setQueueFilter,
  syncQueueFilterButtons,
} from './views/queue.js';
import {
  flushOutbox,
  renderOutboxBadge,
  saveAndTestSettings,
  updateConnUI,
} from './views/settings.js';

function switchAppTab(tab) {
  localStorage.setItem(STORAGE_KEYS.tab, tab);
  if (window.location.hash !== '#' + tab) {
    history.replaceState(null, '', '#' + tab);
  }
  ['capture', 'queue', 'settings'].forEach((k) => {
    document.getElementById(`tab-${k}`).classList.toggle('hidden', k !== tab);
    document.getElementById(`btab-${k}`).classList.toggle('active', k === tab);
  });
  const titles = {
    capture: ['风柳收集箱', '2 秒极速入库'],
    queue: ['收集队列', '点击卡片看全文 · 可补批注'],
    settings: ['我的与设置', 'GitHub 连接 · 外观 · 离线箱'],
  };
  document.getElementById('topbarTitle').textContent = titles[tab][0];
  document.getElementById('topbarSub').textContent = titles[tab][1];
  if (tab === 'queue') loadQueue(false);
}

function bindEvents() {
  // 顶部与底部 Tab 导航
  document.getElementById('connPill').addEventListener('click', () => switchAppTab('settings'));
  document.getElementById('btab-capture').addEventListener('click', () => switchAppTab('capture'));
  document.getElementById('btab-queue').addEventListener('click', () => switchAppTab('queue'));
  document.getElementById('btab-settings').addEventListener('click', () => switchAppTab('settings'));

  // Tab 1: 收集首页
  document.getElementById('modeLinkBtn').addEventListener('click', () => switchCaptureMode('link'));
  document.getElementById('modeIdeaBtn').addEventListener('click', () => switchCaptureMode('idea'));
  document.getElementById('pasteBtn').addEventListener('click', pasteFromClipboard);
  document.getElementById('linkInput').addEventListener('input', () => onLinkInput());
  document.getElementById('voiceBtnLink').addEventListener('click', () => toggleVoice('linkNote'));
  document.getElementById('voiceBtnIdea').addEventListener('click', () => toggleVoice('ideaBody'));
  document.getElementById('ideaKindIdea').addEventListener('click', () => setIdeaKind('idea'));
  document
    .getElementById('ideaKindBip')
    .addEventListener('click', () => setIdeaKind('build_in_public'));

  const submitCallbacks = {
    onRequireSettings: () => switchAppTab('settings'),
    onQueued: () => refreshPendingBadgeOnly(),
    onOutboxChanged: () => renderOutboxBadge(),
  };
  document
    .getElementById('submitLinkBtn')
    .addEventListener('click', () => submitLinkCapture(submitCallbacks));
  document
    .getElementById('submitIdeaBtn')
    .addEventListener('click', () => submitIdeaCapture(submitCallbacks));

  // Tab 2: 队列与抽屉
  document.getElementById('qfPendingBtn').addEventListener('click', () => setQueueFilter('open'));
  document.getElementById('qfSyncedBtn').addEventListener('click', () => setQueueFilter('closed'));
  document.getElementById('refreshQueueBtn').addEventListener('click', () => loadQueue(true));

  document.getElementById('detailSheetBackdrop').addEventListener('click', closeDetailSheet);
  document
    .getElementById('detailSheetPanel')
    .addEventListener('click', (e) => e.stopPropagation());
  document.getElementById('detailSheetCloseTop').addEventListener('click', closeDetailSheet);

  document.getElementById('editSheetBackdrop').addEventListener('click', closeEditSheet);
  document
    .getElementById('editSheetPanel')
    .addEventListener('click', (e) => e.stopPropagation());
  document.getElementById('closeEditSheetBtn').addEventListener('click', closeEditSheet);
  document
    .getElementById('voiceBtnSheet')
    .addEventListener('click', () => toggleVoice('editSheetNote'));
  document.getElementById('saveSheetBtn').addEventListener('click', saveEditSheet);

  // Tab 3: 设置与主题
  document
    .getElementById('saveSettingsBtn')
    .addEventListener('click', () => saveAndTestSettings(() => refreshPendingBadgeOnly()));
  document.getElementById('themeBtnLight').addEventListener('click', () => setThemeMode('light'));
  document.getElementById('themeBtnDark').addEventListener('click', () => setThemeMode('dark'));
  document
    .getElementById('themeBtnSystem')
    .addEventListener('click', () => setThemeMode('system'));
  document
    .getElementById('retryOutboxBtn')
    .addEventListener('click', () => flushOutbox(() => refreshPendingBadgeOnly()));
}

function consumeShareParams() {
  const params = new URLSearchParams(window.location.search);
  const sharedTitle = params.get('title') || '';
  const sharedText = params.get('text') || '';
  const sharedUrl = params.get('url') || '';
  const combined = [sharedTitle, sharedText, sharedUrl].filter(Boolean).join(' ').trim();
  if (combined) {
    document.getElementById('linkInput').value = combined;
    onLinkInput();
    window.history.replaceState({}, document.title, window.location.pathname);
    return true;
  }
  return false;
}

function bootstrap() {
  initTheme();
  bindEvents();
  updateConnUI();
  syncQueueFilterButtons();
  refreshPendingBadgeOnly();

  const hasShared = consumeShareParams();
  if (!hasShared) {
    const hashTab = (window.location.hash || '').replace('#', '');
    const savedTab = hashTab || localStorage.getItem(STORAGE_KEYS.tab) || 'capture';
    if (['capture', 'queue', 'settings'].includes(savedTab)) {
      switchAppTab(savedTab);
    }
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

bootstrap();
