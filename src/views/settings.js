import { createGitHubIssue, testGitHubConnection } from '../github.js';
import { getOutbox, getRepoConfig, saveOutbox, saveRepoConfig, showToast } from '../state.js';

export function updateConnUI() {
  const { repo, token } = getRepoConfig();
  const pill = document.getElementById('connPill');
  const txt = document.getElementById('connPillText');
  if (repo && token) {
    pill.classList.add('ok');
    txt.textContent = '已连仓库';
  } else {
    pill.classList.remove('ok');
    txt.textContent = '配置仓库';
  }
  document.getElementById('repoInput').value = repo || 'liukaiyang11/fengliu-xuanti';
  document.getElementById('tokenInput').value = token;
  renderOutboxBadge();
}

export function renderOutboxBadge() {
  const list = getOutbox();
  const badge = document.getElementById('outboxCountBadge');
  const btn = document.getElementById('retryOutboxBtn');
  badge.textContent = `${list.length} 条待重发`;
  badge.className = list.length > 0 ? 'badge warn' : 'badge ok';
  btn.classList.toggle('hidden', list.length === 0);
}

export async function saveAndTestSettings(onConnected) {
  const repo = document.getElementById('repoInput').value.trim();
  const token = document.getElementById('tokenInput').value.trim();
  if (!repo.includes('/') || !token) {
    return showToast('请填写正确的 owner/repo 和 Token', 'error');
  }
  saveRepoConfig(repo, token);
  updateConnUI();

  const btn = document.getElementById('saveSettingsBtn');
  btn.disabled = true;
  btn.textContent = '正在测试连通性...';
  try {
    await testGitHubConnection(repo, token);
    showToast(`✅ 连接成功：${repo}`, 'success');
    onConnected();
  } catch (err) {
    showToast(`已保存，但连通测试失败：${err.message}`, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = '保存并测试连通性';
  }
}

export async function flushOutbox(onSent) {
  const list = getOutbox();
  if (!list.length) return;
  const remain = [];
  let sent = 0;
  for (const payload of list) {
    try {
      await createGitHubIssue(payload);
      sent++;
    } catch {
      remain.push(payload);
    }
  }
  saveOutbox(remain);
  renderOutboxBadge();
  if (sent > 0) {
    showToast(`已补发 ${sent} 条离线素材`, 'success');
    onSent();
  } else {
    showToast('补发失败，请检查网络与 Token', 'error');
  }
}
