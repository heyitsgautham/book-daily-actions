// Web Speech API wrapper + theme tagger. See docs/EXTRACTION.md.

const THEME_WORDS = {
  focus:      ['deep', 'focus', 'code', 'coding', 'write', 'writing', 'study', 'ship', 'build', 'design', 'concentrate', 'flow', 'work'],
  discipline: ['gym', 'run', 'workout', 'diet', 'sleep', 'early', 'schedule', 'stop', 'quit', 'habit', 'morning', 'wake'],
  social:     ['meet', 'meeting', 'lunch', 'call', 'team', 'client', 'friend', 'network', 'talk', 'present', 'pitch', 'dinner', 'date'],
  strategy:   ['plan', 'decide', 'negotiate', 'deal', 'money', 'invest', 'hire', 'review', 'decision', 'launch', 'pricing'],
  courage:    ['scared', 'nervous', 'anxious', 'hard', 'difficult', 'confront', 'fight', 'ask', 'risky', 'fear', 'tough'],
  habits:     ['evening', 'routine', 'daily', 'today', 'tomorrow', 'commute', 'before', 'after', 'every'],
};

export function extractThemes(transcript) {
  const lower = String(transcript || '').toLowerCase();
  const tokens = new Set(lower.split(/\W+/).filter(Boolean));
  const scores = {};
  for (const theme of Object.keys(THEME_WORDS)) {
    let s = 0;
    for (const w of THEME_WORDS[theme]) if (tokens.has(w)) s += 1;
    if (s > 0) scores[theme] = s;
  }
  return Object.entries(scores)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([t]) => t);
}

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
