import { createHeader } from '../components/header.js';
import { getRoutine, setRoutine, clearRoutine, subscribe } from '../state/store.js';
import { isVoiceSupported, createRecognizer, extractThemes } from '../services/voice.js';
import { isSfxEnabled, setSfxEnabled, playSfx } from '../services/sfx.js';
import { escapeHtml, tapHaptic, todayLong } from '../services/util.js';
import { toast } from '../components/toast.js';

const THEME_LABEL = {
  focus: 'Focus', discipline: 'Discipline', social: 'Social',
  strategy: 'Strategy', courage: 'Courage', habits: 'Habits',
};

export function ProfileScreen() {
  const el = document.createElement('div');
  el.className = 'scr';
  const header = createHeader({ title: 'Profile', eyebrow: 'YOU · TODAY' });
  const scroll = document.createElement('div');
  scroll.className = 'scr-scroll';
  el.appendChild(header.el);
  el.appendChild(scroll);
  header.bindScroll(scroll);

  let recognizer = null;
  let recording = false;
  let interimBuf = '';
  let finalBuf = '';

  function render() {
    const routine = getRoutine();
    const sfxOn = isSfxEnabled();
    const supported = isVoiceSupported();
    scroll.innerHTML = `
      <section class="prof-card">
        <div class="prof-eyebrow">MORNING VOICE</div>
        <h3 class="prof-h">How will your day go?</h3>
        <p class="prof-sub">${supported
          ? 'Tap, talk for 10–30 seconds about today. We’ll curate the action.'
          : 'Voice input isn’t supported on this browser. Type a few words below instead.'}</p>
        <div class="voice-stage">
          <button class="voice-orb ${recording ? 'is-rec' : ''}" id="vo-toggle" aria-label="${recording ? 'Stop recording' : 'Start recording'}">
            <span class="vo-pulse"></span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
              stroke-linecap="round" stroke-linejoin="round">
              <rect x="9" y="3" width="6" height="12" rx="3"/>
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>
            </svg>
          </button>
          <div class="voice-state">${recording ? 'Listening…' : (supported ? 'Tap to start' : 'Type below')}</div>
        </div>
        ${!supported ? `
          <div class="form-field" style="margin-top:14px">
            <input id="vo-fallback" type="text" placeholder="e.g. deep coding then a client call" />
          </div>` : `<div class="voice-transcript" id="vo-trans">${escapeHtml(routine?.transcript || '')}</div>`}
        <div class="prof-row">
          <button class="cta-md" id="vo-save">Curate today</button>
          ${routine ? `<button class="ghost-btn" id="vo-clear">Clear routine</button>` : ''}
        </div>
        ${routine ? `
          <div class="prof-themes">
            <span class="prof-themes-lbl">Themes for ${escapeHtml(routine.date === todayISO() ? 'today' : routine.date)}:</span>
            ${routine.themes.map(t => `<span class="theme-chip">${THEME_LABEL[t] || t}</span>`).join('') || '<em>none picked</em>'}
          </div>` : ''}
      </section>

      <section class="prof-card">
        <div class="prof-eyebrow">SETTINGS</div>
        <div class="settings-row">
          <div>
            <div class="set-title">Sound effects</div>
            <div class="set-sub">Subtle synth feedback for taps and confirms.</div>
          </div>
          <button class="toggle ${sfxOn ? 'is-on' : ''}" id="sfx-toggle" aria-pressed="${sfxOn}">
            <span class="toggle-knob"></span>
          </button>
        </div>
      </section>

      <section class="prof-card">
        <div class="prof-eyebrow">ABOUT</div>
        <p class="prof-about">DailyPage turns the books on your shelf into one small thing
        to try, each day. Five actions per book. Curated to how your day looks.</p>
        <p class="prof-about prof-about-muted">Built with care, on-device only. Your books and routine never leave the phone.</p>
      </section>
    `;

    const orb = scroll.querySelector('#vo-toggle');
    orb.addEventListener('click', () => {
      if (!supported) {
        scroll.querySelector('#vo-fallback')?.focus();
        return;
      }
      tapHaptic('medium');
      if (!recording) startRec();
      else stopRec();
    });

    scroll.querySelector('#vo-save').addEventListener('click', () => {
      const transcript = supported
        ? (finalBuf || interimBuf || scroll.querySelector('#vo-trans')?.textContent || '').trim()
        : (scroll.querySelector('#vo-fallback')?.value || '').trim();
      if (!transcript) { toast('Tell me about your day first.', 'err'); playSfx('error'); return; }
      const themes = extractThemes(transcript);
      setRoutine(themes, transcript);
      playSfx('success'); tapHaptic('success');
      toast(themes.length ? `Curated for: ${themes.map(t => THEME_LABEL[t]).join(' · ')}` : 'Saved. We’ll mix it up today.', 'ok');
    });

    scroll.querySelector('#vo-clear')?.addEventListener('click', () => {
      clearRoutine();
      playSfx('tap'); tapHaptic('light');
      toast('Routine cleared.', 'ok');
    });

    scroll.querySelector('#sfx-toggle').addEventListener('click', (e) => {
      const on = !isSfxEnabled();
      setSfxEnabled(on);
      e.currentTarget.classList.toggle('is-on', on);
      e.currentTarget.setAttribute('aria-pressed', String(on));
      tapHaptic('light');
    });
  }

  function startRec() {
    finalBuf = ''; interimBuf = '';
    recognizer = createRecognizer({
      onInterim: t => {
        interimBuf = t;
        const node = scroll.querySelector('#vo-trans');
        if (node) node.textContent = (finalBuf + ' ' + t).trim();
      },
      onFinal: t => { finalBuf = t; },
      onError: err => { recording = false; render(); toast('Voice error: ' + err, 'err'); playSfx('error'); },
      onEnd: () => { recording = false; render(); },
    });
    if (!recognizer) { toast('Voice not supported.', 'err'); return; }
    recognizer.start();
    recording = true;
    render();
  }

  function stopRec() {
    try { recognizer && recognizer.stop(); } catch {}
    recording = false;
  }

  function todayISO() { return new Date().toISOString().slice(0, 10); }

  const unsub = subscribe(render);
  render();
  return { el, onShow: render, onDestroy: () => { unsub(); try { recognizer && recognizer.abort(); } catch {} } };
}
