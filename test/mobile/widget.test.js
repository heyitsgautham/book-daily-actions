import { afterEach, describe, expect, it, vi } from 'vitest';
import { drainWidgetDoneQueue, updateWidget } from '../../public-mobile/src/services/widget.js';

function withPlugin(plugin) {
  globalThis.window = { Capacitor: { Plugins: plugin ? { Widget: plugin } : {} } };
}

afterEach(() => {
  delete globalThis.window;
});

describe('widget bridge', () => {
  it('sends the plan to the native widget', () => {
    const update = vi.fn(async () => {});
    withPlugin({ update });
    updateWidget({ hasPlan: 1, items: [{ id: 'a' }] });
    expect(update).toHaveBeenCalledWith({ hasPlan: true, items: [{ id: 'a' }] });
  });

  it('sends an empty list when items is not an array', () => {
    const update = vi.fn(async () => {});
    withPlugin({ update });
    updateWidget({ hasPlan: true, items: null });
    expect(update).toHaveBeenCalledWith({ hasPlan: true, items: [] });
  });

  it('is a no-op in a browser without the plugin', async () => {
    withPlugin(null);
    expect(() => updateWidget({ hasPlan: true })).not.toThrow();
    expect(await drainWidgetDoneQueue()).toEqual([]);
  });

  it('returns the ids tapped on the widget', async () => {
    withPlugin({ update: vi.fn(), drainDoneQueue: vi.fn(async () => ({ ids: ['a', 'b'] })) });
    expect(await drainWidgetDoneQueue()).toEqual(['a', 'b']);
  });

  it('treats a failed or malformed drain as no taps', async () => {
    withPlugin({ drainDoneQueue: vi.fn(async () => Promise.reject(new Error('bridge down'))) });
    expect(await drainWidgetDoneQueue()).toEqual([]);
    withPlugin({ drainDoneQueue: vi.fn(async () => ({ ids: 'a' })) });
    expect(await drainWidgetDoneQueue()).toEqual([]);
  });
});
