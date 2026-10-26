// Profile: BYOK Gemini key, sound toggle, about.
import { createHeader } from '../components/header.js';
import { getApiKey, setApiKey } from '../services/gemini.js';
import { isSfxEnabled, setSfxEnabled, playSfx } from '../services/sfx.js';
import { getTheme, setTheme } from '../services/theme.js';
import {
  isNotifySupported,
  getNotifyConfig,
  setNotifyEnabled,
  setNotifyTime,
} from '../services/notify.js';
import { escapeHtml, tapHaptic } from '../services/util.js';
import { toast } from '../components/toast.js';
import {
  subscribe,
  getActionsPerDay,
  setActionsPerDay,
  ACTIONS_PER_DAY_RANGE,
} from '../state/store.js';

function maskKey(k) {
  if (!k) return '';
  if (k.length < 10) return '••••';
  return k.slice(0, 4) + '••••••' + k.slice(-4);
}

export function ProfileScreen() {
  const el = document.createElement('div');
  el.className = 'scr';
  const header = createHeader({ title: 'Profile', eyebrow: 'YOU · SETTINGS' });
  const scroll = document.createElement('div');
  scroll.className = 'scr-scroll';
  el.appendChild(header.el);
  el.appendChild(scroll);
  header.bindScroll(scroll);

  let showKey = false;

  function render() {
    const key = getApiKey();
    const sfxOn = isSfxEnabled();
    const notifySupported = isNotifySupported();
    const notify = getNotifyConfig();
    const apd = getActionsPerDay();
    const { min: apdMin, max: apdMax } = ACTIONS_PER_DAY_RANGE;
    scroll.innerHTML = `
      <section class="prof-card">
        <div class="prof-eyebrow">GEMINI API KEY</div>
        <h3 class="prof-h">Bring your own key</h3>
        <p class="prof-sub">DailyPage uses Gemini for embeddings and curation. Free tier covers daily use. Grab a key at <strong>aistudio.google.com/apikey</strong>.</p>

        <div class="key-row">
          <input id="key-in" type="${showKey ? 'text' : 'password'}"
            placeholder="AIza…"
            value="${escapeHtml(key)}"
            autocomplete="off" spellcheck="false" />
          <button class="ghost-btn" id="key-eye" title="Show/hide">${showKey ? 'Hide' : 'Show'}</button>
        </div>
        <div class="prof-row">
          <button class="cta-md" id="key-save">${key ? 'Update key' : 'Save key'}</button>
          ${key ? `<button class="text-btn danger" id="key-clear">Remove</button>` : ''}
        </div>
        ${key ? `<p class="prof-about prof-about-muted">Currently using <code>${escapeHtml(maskKey(key))}</code></p>` : ''}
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
        <div class="settings-row" style="margin-top:12px">
          <div>
            <div class="set-title">Theme</div>
            <div class="set-sub">System follows your phone setting.</div>
          </div>
          <div class="seg" role="tablist" id="theme-seg">
            ${['system', 'light', 'dark']
              .map(
                (t) => `
              <button role="tab" data-t="${t}" class="seg-btn ${getTheme() === t ? 'is-on' : ''}">${t[0].toUpperCase() + t.slice(1)}</button>
            `,
              )
              .join('')}
          </div>
        </div>
      </section>

      <section class="prof-card">
        <div class="prof-eyebrow">DAILY PLAN</div>
        <div class="settings-row">
          <div>
            <div class="set-title">Actions per day</div>
            <div class="set-sub">How many small actions to surface each morning. Takes effect tomorrow.</div>
          </div>
          <div class="apd-readout"><span id="apd-val">${apd}</span></div>
        </div>
        <input type="range" id="apd-slider" class="apd-slider"
          min="${apdMin}" max="${apdMax}" step="1" value="${apd}" />
      </section>

      ${
        notifySupported
          ? `
      <section class="prof-card">
        <div class="prof-eyebrow">MORNING NOTIFICATION</div>
        <div class="settings-row">
          <div>
            <div class="set-title">Daily reminder</div>
            <div class="set-sub">A nudge each morning that today's page is ready.</div>
          </div>
          <button class="toggle ${notify.enabled ? 'is-on' : ''}" id="notify-toggle" aria-pressed="${notify.enabled}">
            <span class="toggle-knob"></span>
          </button>
        </div>
        <div class="settings-row" id="notify-time-row" style="margin-top:12px" ${notify.enabled ? '' : 'hidden'}>
          <div>
            <div class="set-title">Time</div>
            <div class="set-sub">When the reminder arrives.</div>
          </div>
          <input type="time" id="notify-time" class="time-in" value="${escapeHtml(notify.time)}" />
        </div>
      </section>`
          : ''
      }

      <section class="prof-card">
        <div class="prof-eyebrow">ABOUT</div>
        <p class="prof-about">DailyPage indexes the books on your shelf and pulls ${apd} tiny actions every morning, grounded in real passages, shaped by how your day looks.</p>
        <p class="prof-about prof-about-muted">PDFs stay on device. Only the routine you dictate + retrieved passages are sent to Gemini for generation.</p>
      </section>
    `;

    scroll.querySelector('#key-save').addEventListener('click', () => {
      const v = scroll.querySelector('#key-in').value.trim();
      if (!v) {
        toast('Paste a key first.', 'err');
        playSfx('error');
        return;
      }
      if (!/^AIza[\w-]{20,}$/.test(v)) {
        toast("That doesn't look like a Gemini key.", 'err');
        playSfx('error');
        return;
      }
      setApiKey(v);
      playSfx('success');
      tapHaptic('success');
      toast('Key saved.', 'ok');
      render();
    });

    scroll.querySelector('#key-eye').addEventListener('click', () => {
      showKey = !showKey;
      render();
    });

    scroll.querySelector('#key-clear')?.addEventListener('click', () => {
      if (!confirm('Remove your Gemini key?')) return;
      setApiKey('');
      playSfx('tap');
      tapHaptic('light');
      toast('Key removed.', 'ok');
      render();
    });

    scroll.querySelector('#sfx-toggle').addEventListener('click', (e) => {
      const on = !isSfxEnabled();
      setSfxEnabled(on);
      e.currentTarget.classList.toggle('is-on', on);
      e.currentTarget.setAttribute('aria-pressed', String(on));
      tapHaptic('light');
    });

    scroll.querySelectorAll('#theme-seg .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        setTheme(btn.dataset.t);
        playSfx('toggle');
        tapHaptic('light');
        render();
      });
    });

    const apdSlider = scroll.querySelector('#apd-slider');
    const apdVal = scroll.querySelector('#apd-val');
    if (apdSlider) {
      apdSlider.addEventListener('input', () => {
        apdVal.textContent = apdSlider.value;
      });
      apdSlider.addEventListener('change', () => {
        const v = setActionsPerDay(apdSlider.value);
        apdVal.textContent = v;
        toast(`Tomorrow's plan: ${v} actions.`, 'ok');
        tapHaptic('light');
      });
    }

    const notifyToggle = scroll.querySelector('#notify-toggle');
    if (notifyToggle) {
      notifyToggle.addEventListener('click', async () => {
        const wantOn = !getNotifyConfig().enabled;
        tapHaptic('light');
        try {
          const cfg = await setNotifyEnabled(wantOn);
          if (cfg.enabled) toast(`Reminder set for ${cfg.time}.`, 'ok');
          else if (!wantOn) toast('Reminder off.', 'ok');
        } catch (err) {
          if (err.message === 'permission-denied') {
            toast('Allow notifications in system settings first.', 'err');
            playSfx('error');
          } else {
            toast('Could not set reminder.', 'err');
          }
        }
        render();
      });
    }

    const notifyTime = scroll.querySelector('#notify-time');
    if (notifyTime) {
      notifyTime.addEventListener('change', async () => {
        if (!/^\d{2}:\d{2}$/.test(notifyTime.value)) return;
        try {
          const cfg = await setNotifyTime(notifyTime.value);
          toast(`Reminder set for ${cfg.time}.`, 'ok');
          tapHaptic('light');
        } catch {
          toast('Could not update time.', 'err');
        }
      });
    }
  }

  const unsub = subscribe(render);
  render();
  return { el, onShow: render, onDestroy: unsub };
}
