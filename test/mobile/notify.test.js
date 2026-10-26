import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStorage } from './memoryStorage.js';

const CFG_KEY = 'dailypage:notify:v1';
let plugin;

async function loadNotify({ config, perDay, permission = 'granted' } = {}) {
  vi.resetModules();
  const initial = {};
  if (config) initial[CFG_KEY] = JSON.stringify(config);
  if (perDay) initial['dailypage:actions-per-day:v1'] = String(perDay);
  globalThis.localStorage = memoryStorage(initial);
  plugin = {
    cancel: vi.fn(async () => {}),
    checkPermissions: vi.fn(async () => ({ display: permission })),
    requestPermissions: vi.fn(async () => ({ display: permission })),
    schedule: vi.fn(async () => {}),
  };
  globalThis.window = { Capacitor: { Plugins: { LocalNotifications: plugin } } };
  return import('../../public-mobile/src/services/notify.js');
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  delete globalThis.window;
  delete globalThis.localStorage;
});

describe('notify', () => {
  it('is off at 07:00 until the user turns it on', async () => {
    const notify = await loadNotify();
    expect(notify.getNotifyConfig()).toEqual({ enabled: false, time: '07:00' });
    expect(notify.isNotifySupported()).toBe(true);
  });

  it('schedules a daily notification that names the configured count', async () => {
    const notify = await loadNotify({ perDay: 3 });
    const cfg = await notify.setNotifyEnabled(true);
    expect(cfg).toEqual({ enabled: true, time: '07:00' });
    expect(plugin.cancel).toHaveBeenCalledWith({ notifications: [{ id: 1001 }] });
    const [{ notifications }] = plugin.schedule.mock.calls[0];
    expect(notifications[0]).toMatchObject({
      id: 1001,
      body: '3 small actions from your books. Open when you wake.',
      schedule: { on: { hour: 7, minute: 0 }, allowWhileIdle: true },
    });
  });

  it('moves the schedule when the time changes and ignores a malformed time', async () => {
    const notify = await loadNotify({ config: { enabled: true, time: '07:00' } });
    await notify.setNotifyTime('21:45');
    expect(plugin.schedule.mock.calls.at(-1)[0].notifications[0].schedule.on).toEqual({
      hour: 21,
      minute: 45,
    });
    const before = plugin.schedule.mock.calls.length;
    expect(await notify.setNotifyTime('9pm')).toEqual({ enabled: true, time: '21:45' });
    expect(plugin.schedule.mock.calls.length).toBe(before);
  });

  it('turns itself off and reports a refused permission', async () => {
    const notify = await loadNotify({ permission: 'denied' });
    await expect(notify.setNotifyEnabled(true)).rejects.toThrow('permission-denied');
    expect(notify.getNotifyConfig().enabled).toBe(false);
    expect(plugin.schedule).not.toHaveBeenCalled();
  });

  it('re-arms at boot without asking for permission', async () => {
    const notify = await loadNotify({ config: { enabled: true, time: '06:30' } });
    notify.rescheduleNotify();
    await vi.waitFor(() => expect(plugin.schedule).toHaveBeenCalled());
    expect(plugin.requestPermissions).not.toHaveBeenCalled();
  });

  it('only cancels when turned off', async () => {
    const notify = await loadNotify({ config: { enabled: true, time: '06:30' } });
    await notify.setNotifyEnabled(false);
    expect(plugin.cancel).toHaveBeenCalled();
    expect(plugin.schedule).not.toHaveBeenCalled();
  });

  it('does nothing in a browser without the plugin', async () => {
    const notify = await loadNotify();
    globalThis.window = {};
    expect(notify.isNotifySupported()).toBe(false);
    expect(await notify.setNotifyEnabled(true)).toEqual({ enabled: true, time: '07:00' });
  });
});
