import { listGitHubInboxIssues, patchGitHubIssue } from '../github.js';
import { PLATFORM_ICONS } from '../icons.js';
import {
  extractTweetId,
  extractUrl,
  fetchXTweetMeta,
  formatDisplayTitle,
  parseIssueJsonMeta,
  parseIssueNote,
  replaceIssueNote,
} from '../parser.js';
import { escapeHtml, getRepoConfig, getXCache, showToast, STORAGE_KEYS } from '../state.js';

let queueFilter = localStorage.getItem(STORAGE_KEYS.qfilter) === 'closed' ? 'closed' : 'open';
let cachedIssues = [];
let editingIssue = null;
let viewingIssue = null;

function inferPlatformFromIssue(issue) {
  const labels = (issue.labels || []).map((l) => (l.name || '').toLowerCase());
  if (labels.includes('idea') || labels.includes('build_in_public')) return 'idea';
  for (const p of ['douyin', 'xhs', 'x', 'zhihu', 'bilibili']) {
    if (labels.includes(p)) return p;
  }
  return 'other';
}

function getIssueTweetId(issue) {
  const meta = parseIssueJsonMeta(issue.body);
  return extractTweetId(meta.source_url || issue.title || issue.body || '');
}

export function getQueueFilter() {
  return queueFilter;
}

export function syncQueueFilterButtons() {
  document.getElementById('qfPendingBtn').classList.toggle('active', queueFilter === 'open');
  document.getElementById('qfSyncedBtn').classList.toggle('active', queueFilter === 'closed');
}

export function setQueueFilter(f) {
  queueFilter = f;
  localStorage.setItem(STORAGE_KEYS.qfilter, f);
  syncQueueFilterButtons();
  loadQueue(false);
}

export async function refreshPendingBadgeOnly() {
  const { repo, token } = getRepoConfig();
  if (!repo || !token) return;
  try {
    const issues = await listGitHubInboxIssues('open');
    const badge = document.getElementById('queueBadge');
    badge.textContent = issues.length;
    badge.classList.toggle('hidden', issues.length === 0);
  } catch {
    // silent
  }
}

function renderQueueCards() {
  const box = document.getElementById('queueList');
  if (!cachedIssues.length) {
    box.innerHTML = `<div class="card" style="text-align:center;font-size:13px;color:var(--fl-muted);">${
      queueFilter === 'open' ? '暂无待电脑同步的素材' : '暂无已同步记录'
    }</div>`;
    return;
  }

  const xCache = getXCache();
  box.innerHTML = cachedIssues
    .map((it) => {
      const plat = inferPlatformFromIssue(it);
      const tweetId = plat === 'x' ? getIssueTweetId(it) : '';
      const xMeta = tweetId ? xCache[tweetId] : null;
      const displayTitle = formatDisplayTitle(it.title, plat, xMeta);
      const rawNote = parseIssueNote(it.body);
      const isPlaceholderNote =
        !rawNote ||
        rawNote === '（手机端快速入库，待电脑端补充批注）' ||
        rawNote === '（待补充个人批注）';
      const dateStr = (it.created_at || '').slice(5, 16).replace('T', ' ');
      const isWithdrawn = (it.labels || []).some((l) => l.name === 'withdrawn');
      const badgeHtml =
        queueFilter === 'open'
          ? '<span class="badge warn">待电脑同步</span>'
          : isWithdrawn
          ? '<span class="badge">已撤回</span>'
          : '<span class="badge ok">已进雷达</span>';

      return `
        <div class="q-card" data-issue-card="${it.number}">
          <div class="row-between">
            <span style="display:inline-flex;align-items:center;gap:6px;font-size:11px;font-family:var(--fl-font-mono);color:var(--fl-muted);">
              ${PLATFORM_ICONS[plat] || PLATFORM_ICONS.other}
              <span>#${it.number} · ${dateStr}</span>
            </span>
            ${badgeHtml}
          </div>
          <div class="q-title">${escapeHtml(displayTitle)}</div>
          <div class="q-note ${isPlaceholderNote ? 'empty' : ''}">${
            isPlaceholderNote ? '暂无随手批注（点击查看完整内容）' : escapeHtml(rawNote)
          }</div>
          ${
            queueFilter === 'open'
              ? `<div class="q-actions">
                   <button type="button" class="btn-ghost" data-edit-issue="${it.number}">✏️ 补批注</button>
                   <button type="button" class="btn-danger" data-withdraw-issue="${it.number}">撤回</button>
                 </div>`
              : ''
          }
        </div>
      `;
    })
    .join('');

  box.querySelectorAll('[data-issue-card]').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      openDetailSheet(Number(card.dataset.issueCard));
    });
  });
  box.querySelectorAll('[data-edit-issue]').forEach((btn) => {
    btn.addEventListener('click', () => openEditSheet(Number(btn.dataset.editIssue)));
  });
  box.querySelectorAll('[data-withdraw-issue]').forEach((btn) => {
    btn.addEventListener('click', () => withdrawIssue(Number(btn.dataset.withdrawIssue)));
  });
}

async function resolveMissingXTitles(issues) {
  const xCache = getXCache();
  let updatedAny = false;
  for (const it of issues) {
    const plat = inferPlatformFromIssue(it);
    if (plat !== 'x') continue;
    const tweetId = getIssueTweetId(it);
    if (!tweetId || xCache[tweetId]) continue;
    const meta = await fetchXTweetMeta(tweetId);
    if (meta) {
      updatedAny = true;
      renderQueueCards();
      if (viewingIssue && viewingIssue.number === it.number) {
        renderDetailSheetContent(viewingIssue);
      }
    }
  }
  return updatedAny;
}

export async function loadQueue(showFeedback) {
  const { repo, token } = getRepoConfig();
  const box = document.getElementById('queueList');
  if (!repo || !token) {
    box.innerHTML =
      '<div class="card" style="text-align:center;font-size:13px;color:var(--fl-muted);">请先在「我的」里配置私有仓库与 Token</div>';
    return;
  }
  box.innerHTML =
    '<div class="card" style="text-align:center;font-size:13px;color:var(--fl-muted);">正在同步 GitHub 队列...</div>';

  try {
    const issues = await listGitHubInboxIssues(queueFilter);
    cachedIssues = issues;

    if (queueFilter === 'open') {
      const badge = document.getElementById('queueBadge');
      badge.textContent = issues.length;
      badge.classList.toggle('hidden', issues.length === 0);
    }

    renderQueueCards();
    if (showFeedback) showToast('队列已刷新', 'success');

    // 异步解析历史裸 X 链接的真实标题与正文（不阻塞首屏渲染）
    resolveMissingXTitles(issues);
  } catch (err) {
    box.innerHTML = `<div class="card" style="text-align:center;font-size:13px;color:var(--fl-danger);">拉取失败：${escapeHtml(
      err.message
    )}</div>`;
  }
}

/* ==================== 点击卡片查看完整详情抽屉 ==================== */
function renderDetailSheetContent(issue) {
  const plat = inferPlatformFromIssue(issue);
  const meta = parseIssueJsonMeta(issue.body);
  const tweetId = plat === 'x' ? getIssueTweetId(issue) : '';
  const xMeta = tweetId ? getXCache()[tweetId] : null;
  const displayTitle = formatDisplayTitle(issue.title, plat, xMeta);
  const rawNote = parseIssueNote(issue.body);
  const isPlaceholderNote =
    !rawNote ||
    rawNote === '（手机端快速入库，待电脑端补充批注）' ||
    rawNote === '（待补充个人批注）';
  const sourceUrl = meta.source_url || extractUrl(issue.title) || extractUrl(issue.body);

  document.getElementById('detailSheetHeader').innerHTML = `
    <span style="display:inline-flex;align-items:center;gap:6px;font-size:12px;font-family:var(--fl-font-mono);color:var(--fl-muted);">
      ${PLATFORM_ICONS[plat] || PLATFORM_ICONS.other}
      <span>#${issue.number} · ${(issue.created_at || '').slice(0, 16).replace('T', ' ')}</span>
    </span>
  `;

  const blocks = [];
  blocks.push(`<div style="font-size:15px;font-weight:700;line-height:1.45;">${escapeHtml(displayTitle)}</div>`);

  if (xMeta?.author || meta.author) {
    blocks.push(
      `<div style="font-size:12px;font-family:var(--fl-font-mono);color:var(--fl-muted);">作者：${escapeHtml(
        xMeta?.author || meta.author
      )}${xMeta?.metrics ? ` · ${escapeHtml(xMeta.metrics)}` : ''}</div>`
    );
  }

  if (!isPlaceholderNote) {
    blocks.push(
      `<div class="detail-section highlight"><div style="font-size:11px;font-weight:700;color:var(--fl-orange);margin-bottom:4px;">我的随手批注</div>${escapeHtml(
        rawNote
      )}</div>`
    );
  }

  const contentText = xMeta?.text || meta.raw_input || '';
  if (contentText) {
    blocks.push(
      `<div class="detail-section"><div style="font-size:11px;font-weight:700;color:var(--fl-muted);margin-bottom:4px;">原帖内容</div>${escapeHtml(
        contentText
      )}</div>`
    );
  }

  if (xMeta?.photos?.length) {
    blocks.push(
      `<div class="detail-photos">${xMeta.photos
        .map(
          (url) =>
            `<a href="${escapeHtml(url)}" target="_blank" rel="noreferrer"><img src="${escapeHtml(
              url
            )}" loading="lazy" referrerpolicy="no-referrer" alt="原帖配图" /></a>`
        )
        .join('')}</div>`
    );
  }

  document.getElementById('detailSheetBody').innerHTML = blocks.join('');

  const actions = [];
  if (sourceUrl) {
    actions.push(
      `<a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noreferrer" class="btn-accent" style="flex:1;">↗ 打开原帖</a>`
    );
  }
  if (queueFilter === 'open') {
    actions.push(
      `<button type="button" class="btn-ghost" id="detailEditBtn">✏️ 补批注</button>`
    );
  }
  actions.push(`<button type="button" class="btn-ghost" id="detailCloseActionBtn">关闭</button>`);
  document.getElementById('detailSheetActions').innerHTML = actions.join('');

  const editBtn = document.getElementById('detailEditBtn');
  if (editBtn) {
    editBtn.addEventListener('click', () => {
      closeDetailSheet();
      openEditSheet(issue.number);
    });
  }
  document
    .getElementById('detailCloseActionBtn')
    ?.addEventListener('click', closeDetailSheet);
}

export async function openDetailSheet(issueNumber) {
  const issue = cachedIssues.find((x) => x.number === issueNumber);
  if (!issue) return;
  viewingIssue = issue;
  renderDetailSheetContent(issue);
  document.getElementById('detailSheetBackdrop').classList.remove('hidden');

  // 若点击的是尚未缓存的 X 链接，立刻现场补拉完整正文与配图
  const plat = inferPlatformFromIssue(issue);
  const tweetId = plat === 'x' ? getIssueTweetId(issue) : '';
  if (tweetId && !getXCache()[tweetId]) {
    const meta = await fetchXTweetMeta(tweetId);
    if (meta && viewingIssue?.number === issue.number) {
      renderDetailSheetContent(issue);
      renderQueueCards();
    }
  }
}

export function closeDetailSheet() {
  viewingIssue = null;
  document.getElementById('detailSheetBackdrop').classList.add('hidden');
}

/* ==================== 事后补批注抽屉 ==================== */
export function openEditSheet(issueNumber) {
  const issue = cachedIssues.find((x) => x.number === issueNumber);
  if (!issue) return;
  editingIssue = issue;
  const plat = inferPlatformFromIssue(issue);
  const tweetId = plat === 'x' ? getIssueTweetId(issue) : '';
  const xMeta = tweetId ? getXCache()[tweetId] : null;
  document.getElementById('editSheetTitle').textContent = `#${issue.number} · ${formatDisplayTitle(
    issue.title,
    plat,
    xMeta
  )}`;
  const note = parseIssueNote(issue.body);
  document.getElementById('editSheetNote').value = note.startsWith('（手机端快速入库') ? '' : note;
  document.getElementById('editSheetBackdrop').classList.remove('hidden');
}

export function closeEditSheet() {
  editingIssue = null;
  document.getElementById('editSheetBackdrop').classList.add('hidden');
}

export async function saveEditSheet() {
  if (!editingIssue) return;
  const newNote = document.getElementById('editSheetNote').value.trim();
  const newBody = replaceIssueNote(editingIssue.body, newNote);
  const btn = document.getElementById('saveSheetBtn');
  btn.disabled = true;
  btn.textContent = '保存中...';
  try {
    await patchGitHubIssue(editingIssue.number, { body: newBody });
    closeEditSheet();
    showToast('✅ 批注已更新到队列', 'success');
    loadQueue(false);
  } catch (err) {
    showToast(`更新失败：${err.message}`, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = '保存并同步到队列';
  }
}

export async function withdrawIssue(issueNumber) {
  const issue = cachedIssues.find((x) => x.number === issueNumber);
  const labels = (issue?.labels || []).map((l) => l.name);
  if (!labels.includes('withdrawn')) labels.push('withdrawn');
  try {
    await patchGitHubIssue(issueNumber, { state: 'closed', labels });
    showToast(`已撤回 #${issueNumber}`, 'success');
    loadQueue(false);
  } catch (err) {
    showToast(`撤回失败：${err.message}`, 'error');
  }
}
