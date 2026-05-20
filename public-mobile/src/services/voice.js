// Web Speech API wrapper. Returns null if unsupported.
export function isVoiceSupported() {
  return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function createRecognizer({ onInterim, onFinal, onError, onEnd }) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return null;
  const rec = new SR();
  rec.continuous = true;
  rec.interimResults = true;
  rec.lang = navigator.language || 'en-US';
  let finalText = '';
  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += r[0].transcript + ' ';
      else interim += r[0].transcript;
    }
    if (interim && onInterim) onInterim(interim);
  };
  rec.onerror = (e) => onError && onError(e.error || 'unknown');
  rec.onend = () => {
    onFinal && onFinal(finalText.trim());
    onEnd && onEnd();
  };
  return {
    start: () => { finalText = ''; rec.start(); },
    stop: () => rec.stop(),
    abort: () => rec.abort(),
  };
}
