import { createGitHubIssue } from '../github.js';
import { PLATFORM_ICONS, PLATFORM_NAMES } from '../icons.js';
import { fetchXTweetMeta, parseLinkPayload } from '../parser.js';
import { getOutbox, saveOutbox, showToast } from '../state.js';

let ideaKind = 'idea';
let resolvedXMeta = null;
let lookupSeq = 0;

export function switchCaptureMode(mode) {
  const isLink = mode === 'link';
  document.getElementById('pane-link').classList.toggle('hidden', !isLink);
  document.getElementById('pane-idea').classList.toggle('hidden', isLink);
  document.getElementById('modeLinkBtn').classList.toggle('active', isLink);
  document.getElementById('modeIdeaBtn').classList.toggle('active', !isLink);
}

export function setIdeaKind(kind) {
  ideaKind = kind;
  document.getElementById('ideaKindIdea').classList.toggle('active', kind === 'idea');
  document.getElementById('ideaKindBip').classList.toggle('active', kind === 'build_in_public');
}

function renderDetectCard(p, xMeta) {
  const mediaLabels = {
    image_post: '图文',
    video: '视频',
    article: '长文',
    text: '推文',
    '': '链接',
  };
  const effectiveMedia = xMeta?.mediaType || p.mediaType;
  document.getElementById('detectPlatWrap').innerHTML =
    (PLATFORM_ICONS[p.platform] || PLATFORM_ICONS.other) +
    `<span>${PLATFORM_NAMES[p.platform] || p.platform}</span>`;
  document.getElementById('detectMedia').textContent =
    mediaLabels[effectiveMedia] || (p.platform === 'x' ? '解析中...' : '链接');

  const displayTitle = xMeta?.title
    ? xMeta.title
    : p.title.startsWith('http') && p.platform === 'x'
    ? '正在通过 fxtwitter 解析 X 推文真实标题...'
    : p.title;
  document.getElementById('detectTitle').textContent = displayTitle;

  const authorText = xMeta?.author
    ? `作者：${xMeta.author}${xMeta.metrics ? ` · ${xMeta.metrics}` : ''}`
    : p.author
    ? `作者：${p.author}`
    : '无需手选分类，入库后自动解析';
  document.getElementById('detectAuthor').textContent = authorText;
  document.getElementById('detectCard').classList.remove('hidden');
}

export async function onLinkInput() {
  const raw = document.getElementById('linkInput').value.trim();
  const card = document.getElementById('detectCard');
  resolvedXMeta = null;
  if (!raw) {
    card.classList.add('hidden');
    return;
  }
  const parsed = parseLinkPayload(raw);
  renderDetectCard(parsed, null);

  if (parsed.platform === 'x' && parsed.tweetId) {
    const seq = ++lookupSeq;
    const xMeta = await fetchXTweetMeta(parsed.tweetId);
    if (seq === lookupSeq && xMeta) {
      resolvedXMeta = xMeta;
      renderDetectCard(parsed, xMeta);
    }
  }
}

export async function pasteFromClipboard() {
  try {
    const text = await navigator.clipboard.readText();
    if (!text) return showToast('剪贴板为空', 'error');
    document.getElementById('linkInput').value = text.trim();
    await onLinkInput();
    showToast('已粘贴并自动识别来源', 'success');
  } catch {
    document.getElementById('linkInput').focus();
    showToast('请直接在输入框长按粘贴');
  }
}

export async function submitLinkCapture({ onRequireSettings, onQueued, onOutboxChanged }) {
  const raw = document.getElementById('linkInput').value.trim();
  const note = document.getElementById('linkNote').value.trim();
  if (!raw) return showToast('请先粘贴链接或分享口令', 'error');

  const parsed = parseLinkPayload(raw);
  const btn = document.getElementById('submitLinkBtn');
  btn.disabled = true;
  btn.textContent = '正在扔进队列...';

  try {
    // 若用户粘贴后立刻提交，补等一次 X 真实标题解析
    let xMeta = resolvedXMeta;
    if (!xMeta && parsed.platform === 'x' && parsed.tweetId) {
      xMeta = await fetchXTweetMeta(parsed.tweetId);
    }

    const finalTitle = xMeta?.title || parsed.title;
    const finalAuthor = xMeta?.author || parsed.author;
    const finalMedia = xMeta?.mediaType || parsed.mediaType;

    const bodyParts = [
      '```json',
      JSON.stringify(
        {
          source_type: 'external_hit',
          platform: parsed.platform,
          source_url: parsed.url,
          author: finalAuthor,
          media_type: finalMedia,
          raw_input: raw,
          captured_at: new Date().toISOString(),
        },
        null,
        2
      ),
      '```',
      '',
      '## 我的随手批注（大脑初筛）',
      note || '（手机端快速入库，待电脑端补充批注）',
    ];

    if (xMeta?.text) {
      bodyParts.push('', '## 原帖正文预览', xMeta.text);
    }

    const payload = {
      title: finalTitle,
      body: bodyParts.join('\n'),
      labels: ['inbox', parsed.platform, 'external_hit'],
    };

    const created = await createGitHubIssue(payload);
    document.getElementById('linkInput').value = '';
    document.getElementById('linkNote').value = '';
    document.getElementById('detectCard').classList.add('hidden');
    resolvedXMeta = null;
    showToast(`✅ 已入队列 #${created.number}`, 'success');
    onQueued();
  } catch (err) {
    if (err.message === 'UNCONFIGURED') {
      onRequireSettings();
      showToast('请先在「我的」里配置私有仓库与 Token', 'error');
    } else if (!navigator.onLine || String(err.message).includes('Failed to fetch')) {
      const outbox = getOutbox();
      outbox.unshift({
        title: parsed.title,
        body: `\`\`\`json\n${JSON.stringify({ source_type: 'external_hit', platform: parsed.platform, source_url: parsed.url, raw_input: raw })}\n\`\`\`\n\n## 我的随手批注（大脑初筛）\n${note || '（手机端快速入库，待电脑端补充批注）'}`,
        labels: ['inbox', parsed.platform, 'external_hit'],
      });
      saveOutbox(outbox);
      onOutboxChanged();
      document.getElementById('linkInput').value = '';
      document.getElementById('linkNote').value = '';
      document.getElementById('detectCard').classList.add('hidden');
      showToast('当前离线，已暂存离线箱，有网一键补发');
    } else {
      showToast(`提交失败：${err.message}`, 'error');
    }
  } finally {
    btn.disabled = false;
    btn.textContent = '扔进风柳雷达';
  }
}

export async function submitIdeaCapture({ onRequireSettings, onQueued, onOutboxChanged }) {
  const title = document.getElementById('ideaTitle').value.trim();
  const note = document.getElementById('ideaBody').value.trim();
  if (!title) return showToast('请先输入一句话标题', 'error');

  const payload = {
    title: title.slice(0, 72),
    body: [
      '```json',
      JSON.stringify(
        {
          source_type: ideaKind,
          platform: 'other',
          source_url: '',
          author: '风柳随手记',
          media_type: 'text',
          raw_input: note,
          captured_at: new Date().toISOString(),
        },
        null,
        2
      ),
      '```',
      '',
      '## 我的随手批注（大脑初筛）',
      note || title,
    ].join('\n'),
    labels: ['inbox', 'other', ideaKind],
  };

  const btn = document.getElementById('submitIdeaBtn');
  btn.disabled = true;
  btn.textContent = '正在保存灵感...';
  try {
    const created = await createGitHubIssue(payload);
    document.getElementById('ideaTitle').value = '';
    document.getElementById('ideaBody').value = '';
    showToast(`💡 随手灵感已入队列 #${created.number}`, 'success');
    onQueued();
  } catch (err) {
    if (err.message === 'UNCONFIGURED') {
      onRequireSettings();
      showToast('请先在「我的」里配置私有仓库与 Token', 'error');
    } else if (!navigator.onLine || String(err.message).includes('Failed to fetch')) {
      const outbox = getOutbox();
      outbox.unshift(payload);
      saveOutbox(outbox);
      onOutboxChanged();
      document.getElementById('ideaTitle').value = '';
      document.getElementById('ideaBody').value = '';
      showToast('当前离线，灵感已暂存本地');
    } else {
      showToast(`提交失败：${err.message}`, 'error');
    }
  } finally {
    btn.disabled = false;
    btn.textContent = '存为随手灵感';
  }
}
