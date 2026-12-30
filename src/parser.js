import { PLATFORM_NAMES } from './icons.js';
import { getXCache, setXCacheEntry } from './state.js';

export function extractUrl(text) {
  const m = (text || '').match(/https?:\/\/[^\s)>"'）]+/i);
  return m ? m[0] : '';
}

export function extractTweetId(text) {
  const m = (text || '').match(/(?:x|twitter)\.com\/[^/\s]+\/status\/(\d+)/i);
  return m ? m[1] : '';
}

export function detectPlatform(text) {
  const t = (text || '').toLowerCase();
  if (t.includes('douyin.com') || t.includes('iesdouyin.com') || t.includes('打开抖音')) return 'douyin';
  if (t.includes('xiaohongshu.com') || t.includes('xhslink.com') || t.includes('小红书')) return 'xhs';
  if (t.includes('x.com/') || t.includes('twitter.com/')) return 'x';
  if (t.includes('zhihu.com')) return 'zhihu';
  if (t.includes('bilibili.com') || t.includes('b23.tv')) return 'bilibili';
  if (t.includes('mp.weixin.qq.com')) return 'wechat';
  return 'other';
}

export function parseLinkPayload(raw) {
  const url = extractUrl(raw);
  const platform = detectPlatform(raw);
  let author = '';
  let mediaType = '';
  let cleaned = (raw || '').replace(url, ' ').trim();

  const dyAuthor = cleaned.match(/看看[【\[]([^】\]]+?)(?:的图文作品|的作品)[】\]]/);
  if (dyAuthor) {
    author = dyAuthor[1].trim();
    mediaType = cleaned.includes('的图文作品') ? 'image_post' : 'video';
  } else if (platform === 'douyin') {
    mediaType = 'video';
  } else if (platform === 'xhs') {
    mediaType = cleaned.includes('视频') ? 'video' : 'image_post';
  } else if (platform === 'zhihu' || platform === 'wechat') {
    mediaType = 'article';
  } else if (platform === 'x') {
    mediaType = 'text';
  }

  cleaned = cleaned
    .replace(/^\s*\d+(?:\.\d+)?\s*/, '')
    .replace(/复制打开抖音[，,\s]*看看[【\[][^】\]]+[】\]]\s*/g, '')
    .replace(/复制此链接[，,\s]*打开Dou音搜索[，,\s]*直接观看视频[!！]?\s*/gi, '')
    .replace(/[A-Za-z0-9]{2,5}:\/\s*\d{2}\/\d{2}.*$/g, '')
    .replace(/复制本条信息[，,\s]*打开[【\[]小红书[】\]]App查看精彩内容[!！]?\s*/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  const title = (cleaned || url || raw || '未命名素材').slice(0, 72);
  return { url, platform, author, mediaType, title, tweetId: extractTweetId(url || raw) };
}

/**
 * 浏览器直连免费 fxtwitter API（已实测支持 CORS: access-control-allow-origin: *），
 * 实时解析 X 推文的真实标题、正文、作者、数据与配图。
 */
export async function fetchXTweetMeta(tweetId) {
  if (!tweetId) return null;
  const cache = typeof localStorage !== 'undefined' ? getXCache() : {};
  if (cache[tweetId]) return cache[tweetId];

  try {
    const res = await fetch(`https://api.fxtwitter.com/status/${tweetId}`);
    if (!res.ok) return null;
    const data = await res.json();
    const tw = data.tweet || {};
    const authorName = tw.author?.name || '';
    const handle = tw.author?.screen_name || '';
    const articleTitle = (tw.article?.title || '').trim();
    const fullText = (tw.text || '').trim();
    const firstLine = (articleTitle || (fullText.split('\n').find((l) => l.trim()) || '')).trim();
    const photos = (tw.media?.photos || []).map((p) => p.url).filter(Boolean);
    const videos = (tw.media?.videos || []).map((v) => v.url).filter(Boolean);

    let mediaType = 'text';
    if (articleTitle) mediaType = 'article';
    else if (videos.length) mediaType = 'video';
    else if (photos.length) mediaType = 'image_post';

    const meta = {
      tweetId,
      title: (firstLine || `X 推文`).slice(0, 72),
      text: fullText,
      author: handle ? `${authorName} (@${handle})` : authorName,
      mediaType,
      photos,
      videos,
      metrics: `曝光 ${tw.views || 0} · 赞 ${tw.likes || 0} · 转 ${tw.retweets || 0} · 藏 ${tw.bookmarks || 0}`,
    };
    if (typeof localStorage !== 'undefined') {
      setXCacheEntry(tweetId, meta);
    }
    return meta;
  } catch {
    return null;
  }
}

export function parseIssueJsonMeta(body) {
  const m = (body || '').match(/```json\s*\n([\s\S]*?)\n```/);
  if (!m) return {};
  try {
    return JSON.parse(m[1]);
  } catch {
    return {};
  }
}

export function parseIssueNote(body) {
  const m = (body || '').match(/##\s*我的随手批注[^\n]*\n([\s\S]*)$/);
  return m ? m[1].trim() : '';
}

export function replaceIssueNote(body, newNote) {
  const marker = /##\s*我的随手批注[^\n]*\n[\s\S]*$/;
  const replacement = `## 我的随手批注（大脑初筛）\n${newNote || '（手机端快速入库，待电脑端补充批注）'}`;
  if (marker.test(body || '')) {
    return body.replace(marker, replacement);
  }
  return `${(body || '').trim()}\n\n${replacement}`;
}

export function formatDisplayTitle(rawTitle, plat, cachedXMeta) {
  if (cachedXMeta?.title) return cachedXMeta.title;
  const t = (rawTitle || '').trim();
  if (!t) return '未命名素材';
  if (t.includes('复制打开抖音') || t.includes('复制本条信息')) {
    const parsed = parseLinkPayload(t);
    if (parsed.title && !/^https?:\/\//i.test(parsed.title)) return parsed.title;
  }
  if (/^https?:\/\//i.test(t)) {
    return plat === 'x' ? '正在解析 X 推文标题...' : `${PLATFORM_NAMES[plat] || '外部'}链接素材`;
  }
  return t;
}
