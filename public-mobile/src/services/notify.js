// Morning notification: one recurring daily local notification.
// Config { enabled, time:"HH:MM" } persisted in localStorage.
// Uses @capacitor/local-notifications via the runtime bridge — no backend.

import { getActionsPerDay } from './actionsPerDay.js';

const CFG_KEY = 'dailypage:notify:v1';
const NOTIF_ID = 1001;

function plugin() {
  return (
    (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications) ||
    null
  );
}

export function isNotifySupported() {
  return !!plugin();
}

export function getNotifyConfig() {
  try {
    const c = JSON.parse(localStorage.getItem(CFG_KEY));
    if (c && typeof c.enabled === 'boolean' && /^\d{2}:\d{2}$/.test(c.time || '')) return c;
  } catch {}
  return { enabled: false, time: '07:00' };
}

function saveConfig(c) {
  localStorage.setItem(CFG_KEY, JSON.stringify(c));
}

// Cancel any existing schedule, then re-create it if enabled.
// requestIfNeeded=true asks for permission (use only from a user gesture).
// Throws 'permission-denied' if enabled but the user refuses.
async function applyNotify(requestIfNeeded) {
  const P = plugin();
  if (!P) return;
  const cfg = getNotifyConfig();
  try {
    await P.cancel({ notifications: [{ id: NOTIF_ID }] });
  } catch {}
  if (!cfg.enabled) return;

  let granted = (await P.checkPermissions()).display === 'granted';
  if (!granted && requestIfNeeded) {
    granted = (await P.requestPermissions()).display === 'granted';
  }
  if (!granted) {
    cfg.enabled = false;
    saveConfig(cfg);
    if (requestIfNeeded) throw new Error('permission-denied');
    return;
  }

  const [hour, minute] = cfg.time.split(':').map(Number);
  await P.schedule({
    notifications: [
      {
        id: NOTIF_ID,
        title: "Today's page is ready",
        body: `${getActionsPerDay()} small actions from your books. Open when you wake.`,
        schedule: { on: { hour, minute }, allowWhileIdle: true },
      },
    ],
  });
}

export async function setNotifyEnabled(enabled) {
  const cfg = getNotifyConfig();
  cfg.enabled = enabled;
  saveConfig(cfg);
  await applyNotify(true);
  return getNotifyConfig();
}

export async function setNotifyTime(time) {
  if (!/^\d{2}:\d{2}$/.test(time)) return getNotifyConfig();
  const cfg = getNotifyConfig();
  cfg.time = time;
  saveConfig(cfg);
  await applyNotify(true);
  return getNotifyConfig();
}

// Boot hook: re-arm the schedule if already enabled + permitted. Never prompts.
export function rescheduleNotify() {
  applyNotify(false).catch(() => {});
}
