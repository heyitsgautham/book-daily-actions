// Voice capture via custom ContinuousSpeech Capacitor plugin (on-device when available).
// Live partial transcripts stream to the textarea; segments are committed by the plugin.
function nativePlugin() {
  const Cap = window.Capacitor;
  if (!Cap || !Cap.isNativePlatform || !Cap.isNativePlatform()) return null;
  return Cap.Plugins?.ContinuousSpeech || null;
}

export function isVoiceSupported() {
  if (nativePlugin()) return true;
  return !!(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function createRecognizer({ onInterim, onFinal, onError, onEnd }) {
  const SP = nativePlugin();
  if (SP) return createNativeRecognizer(SP, { onInterim, onFinal, onError, onEnd });
  return createWebRecognizer({ onInterim, onFinal, onError, onEnd });
}

function createNativeRecognizer(SP, { onInterim, onFinal, onError, onEnd }) {
  const handles = [];
  let started = false;
  let ended = false;

  function cleanup() {
    while (handles.length) {
      try {
        handles.pop()?.remove();
      } catch {}
    }
  }

  function finish(transcript) {
    if (ended) return;
    ended = true;
    onFinal?.(transcript || '');
    onEnd?.();
    cleanup();
  }

  return {
    start: async () => {
      if (started) return;
      started = true;
      ended = false;
      try {
        const a = await SP.available();
        if (!a?.available) {
          onError?.('service-not-allowed');
          started = false;
          return;
        }
      } catch {}
      handles.push(
        await SP.addListener('partial', ({ joined }) => {
          if (joined) onInterim?.(joined);
        }),
      );
      handles.push(
        await SP.addListener('segment', ({ committed }) => {
          if (committed) onInterim?.(committed);
        }),
      );
      handles.push(
        await SP.addListener('end', ({ transcript }) => {
          finish(transcript || '');
        }),
      );
      handles.push(
        await SP.addListener('error', ({ error }) => {
          onError?.(error || 'unknown');
          finish('');
        }),
      );
      try {
        await SP.start();
      } catch (e) {
        const m = String(e?.message || e || '').toLowerCase();
        onError?.(
          m.includes('denied') || m.includes('permission')
            ? 'not-allowed'
            : String(e?.message || e),
        );
        finish('');
        started = false;
      }
    },
    stop: async () => {
      try {
        await SP.stop();
      } catch {}
    },
    abort: async () => {
      try {
        await SP.stop();
      } catch {}
      cleanup();
      ended = true;
    },
  };
}

function createWebRecognizer({ onInterim, onFinal, onError, onEnd }) {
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
    if (interim && onInterim) onInterim((finalText + interim).trim());
  };
  rec.onerror = (e) => onError && onError(e.error || 'unknown');
  rec.onend = () => {
    onFinal && onFinal(finalText.trim());
    onEnd && onEnd();
  };
  return {
    start: () => {
      finalText = '';
      rec.start();
    },
    stop: () => rec.stop(),
    abort: () => rec.abort(),
  };
}
