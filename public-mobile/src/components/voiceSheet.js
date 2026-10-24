// Bottom-sheet modal to capture today's routine via voice (with type fallback).
import { isVoiceSupported, createRecognizer } from '../services/voice.js';
import { playSfx } from '../services/sfx.js';
import { tapHaptic } from '../services/util.js';
import { getActionsPerDay } from '../state/store.js';

export function openVoiceSheet({ onSubmit, onSkip, onSurprise }) {
  const sheet = document.createElement('div');
  sheet.className = 'sheet-backdrop';
  sheet.innerHTML = `
    <div class="sheet" role="dialog" aria-modal="true">
      <div class="sheet-grip"></div>
      <div class="sheet-eyebrow">MORNING · ROUTINE</div>
      <h2 class="sheet-h">What does today look like?</h2>
      <p class="sheet-sub">Tap the mic. Say a sentence or two — meetings, mood, what you want to lean into.</p>
      <div class="voice-stage">
        <button class="voice-orb" id="vs-orb" aria-label="Start recording">
          <span class="vo-pulse"></span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
            stroke-linecap="round" stroke-linejoin="round">
            <rect x="9" y="3" width="6" height="12" rx="3"/>
            <path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>
        </button>
        <div class="voice-state" id="vs-state">Tap to start</div>
      </div>
      <textarea id="vs-text" placeholder="…or type it" rows="3"></textarea>
      <div class="sheet-actions">
        <button class="cta-lg" id="vs-go">Curate my ${getActionsPerDay()} actions</button>
        <button class="ghost-btn" id="vs-surprise">Surprise me instead</button>
        <button class="text-btn" id="vs-skip">Skip for today</button>
      </div>
    </div>`;

  let recording = false;
  let recognizer = null;

  function close() {
    try {
      recognizer && recognizer.abort();
    } catch {}
    sheet.classList.remove('show');
    setTimeout(() => sheet.remove(), 220);
  }

  const orb = sheet.querySelector('#vs-orb');
  const stateEl = sheet.querySelector('#vs-state');
  const ta = sheet.querySelector('#vs-text');

  orb.addEventListener('click', () => {
    if (!isVoiceSupported()) {
      ta.focus();
      stateEl.textContent = 'Voice not supported — type instead';
      return;
    }
    tapHaptic('medium');
    if (recording) {
      recording = false;
      orb.classList.remove('is-rec');
      stateEl.textContent = ta.value ? 'Tap to add more' : 'Tap to start';
      Promise.resolve(recognizer.stop()).catch(() => {});
      return;
    }
    const seed = (ta.value || '').trim();
    recognizer = createRecognizer({
      onInterim: (t) => {
        const live = (t || '').trim();
        ta.value = seed ? (seed + ' ' + live).trim() : live;
      },
      onFinal: (t) => {
        const final = (t || '').trim();
        if (final) ta.value = seed ? (seed + ' ' + final).trim() : final;
      },
      onError: (code) => {
        recording = false;
        orb.classList.remove('is-rec');
        const msg =
          code === 'not-allowed' || code === 'service-not-allowed'
            ? 'Mic blocked — allow in settings or type below'
            : code === 'network'
              ? 'Network error — type below'
              : code === 'no-speech'
                ? "Didn't catch that — tap again or type"
                : 'Voice unavailable — type below';
        stateEl.textContent = msg;
      },
      onEnd: () => {
        recording = false;
        orb.classList.remove('is-rec');
        stateEl.textContent = ta.value ? 'Tap to add more' : 'Tap to start';
      },
    });
    if (!recognizer) {
      stateEl.textContent = 'Voice not supported';
      return;
    }
    recognizer.start();
    recording = true;
    orb.classList.add('is-rec');
    stateEl.textContent = 'Listening…';
  });

  sheet.querySelector('#vs-go').addEventListener('click', () => {
    const t = (ta.value || '').trim();
    if (!t) {
      stateEl.textContent = 'Say or type something first';
      tapHaptic('error');
      playSfx('error');
      return;
    }
    playSfx('success');
    tapHaptic('success');
    close();
    onSubmit?.(t);
  });

  sheet.querySelector('#vs-surprise').addEventListener('click', () => {
    playSfx('tap');
    tapHaptic('light');
    close();
    onSurprise?.();
  });

  sheet.querySelector('#vs-skip').addEventListener('click', () => {
    playSfx('tap');
    tapHaptic('light');
    close();
    onSkip?.();
  });

  sheet.addEventListener('click', (e) => {
    if (e.target === sheet) close();
  });

  document.body.appendChild(sheet);
  requestAnimationFrame(() => sheet.classList.add('show'));
  return { close };
}
