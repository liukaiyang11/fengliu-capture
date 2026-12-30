import { showToast } from './state.js';

let activeRecognition = null;
let activeVoiceTarget = null;

function getVoiceBtnForTarget(targetId) {
  if (targetId === 'linkNote') return document.getElementById('voiceBtnLink');
  if (targetId === 'ideaBody') return document.getElementById('voiceBtnIdea');
  return document.getElementById('voiceBtnSheet');
}

function resetVoiceBtn(targetId) {
  const btn = getVoiceBtnForTarget(targetId);
  if (!btn) return;
  btn.classList.remove('recording');
  btn.textContent =
    targetId === 'linkNote'
      ? '🎙️ 语音说一句'
      : targetId === 'ideaBody'
      ? '🎙️ 语音记录'
      : '🎙️ 语音补充';
}

export function toggleVoice(targetId) {
  if (activeRecognition) {
    activeRecognition.stop();
    return;
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    const box = document.getElementById(targetId);
    if (box) box.focus();
    showToast('当前浏览器不支持网页语音，请直接点键盘麦克风键', 'error');
    return;
  }

  const rec = new SR();
  rec.lang = 'zh-CN';
  rec.continuous = true;
  rec.interimResults = false;
  activeRecognition = rec;
  activeVoiceTarget = targetId;

  const btn = getVoiceBtnForTarget(targetId);
  if (btn) {
    btn.classList.add('recording');
    btn.textContent = '⏹ 正在听... 点停止';
  }

  rec.onresult = (event) => {
    let finalTranscript = '';
    for (let i = event.resultIndex; i < event.results.length; i++) {
      if (event.results[i].isFinal) {
        finalTranscript += event.results[i][0].transcript;
      }
    }
    if (finalTranscript.trim()) {
      const box = document.getElementById(targetId);
      if (box) {
        box.value = (box.value ? box.value.trimEnd() + '\n' : '') + finalTranscript.trim();
      }
    }
  };

  rec.onerror = (ev) => {
    if (ev.error === 'not-allowed') {
      showToast('请在浏览器权限中允许麦克风访问', 'error');
    } else if (ev.error !== 'aborted') {
      showToast(`语音识别中断（${ev.error}），可点键盘语音键`, 'error');
    }
  };

  rec.onend = () => {
    const t = activeVoiceTarget;
    activeRecognition = null;
    activeVoiceTarget = null;
    if (t) resetVoiceBtn(t);
  };

  try {
    rec.start();
  } catch {
    activeRecognition = null;
    activeVoiceTarget = null;
    resetVoiceBtn(targetId);
  }
}
