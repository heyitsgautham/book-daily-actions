import * as Sentry from '@sentry/node';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createErrorReporter, noopReporter } from '../src/errorReporter.js';

const DSN = 'https://public@o1.ingest.sentry.io/2';

// A real Sentry transport that keeps each envelope instead of sending it.
function recordingTransport() {
  const events = [];
  const transport = (options) =>
    Sentry.createTransport(options, async (request) => {
      const body =
        typeof request.body === 'string' ? request.body : new TextDecoder().decode(request.body);
      const [, itemHeader, item] = body.split('\n');
      if (JSON.parse(itemHeader).type === 'event') events.push(JSON.parse(item));
      return { statusCode: 200 };
    });
  return { events, transport };
}

afterEach(async () => {
  await Sentry.close();
});

describe('createErrorReporter', () => {
  it('is a no-op that never loads the SDK when no DSN is set', async () => {
    const loadSdk = vi.fn();
    const reporter = await createErrorReporter({ dsn: undefined }, { loadSdk });
    expect(reporter).toBe(noopReporter);
    expect(reporter.enabled).toBe(false);
    expect(loadSdk).not.toHaveBeenCalled();
    reporter.capture(new Error('ignored'));
    await expect(reporter.flush()).resolves.toBe(true);
  });

  it('sends a captured error to Sentry tagged with its request id', async () => {
    const { events, transport } = recordingTransport();
    const reporter = await createErrorReporter({
      dsn: DSN,
      environment: 'test',
      release: 'dailypage@0.0.0-test',
      transport,
    });
    expect(reporter.enabled).toBe(true);

    reporter.capture(new Error('shelf write failed'), {
      requestId: 'req-42',
      route: 'POST /api/books',
    });
    await expect(reporter.flush(2000)).resolves.toBe(true);

    expect(events).toHaveLength(1);
    const [event] = events;
    expect(event.exception.values[0]).toMatchObject({
      type: 'Error',
      value: 'shelf write failed',
    });
    expect(event.tags).toEqual({ request_id: 'req-42' });
    expect(event.extra).toEqual({ route: 'POST /api/books' });
    expect(event.environment).toBe('test');
    expect(event.release).toBe('dailypage@0.0.0-test');
    // No request data or user info leaves the server.
    expect(event.request).toBeUndefined();
    expect(event.user).toBeUndefined();
  });

  it('keeps one capture context from leaking into the next', async () => {
    const { events, transport } = recordingTransport();
    const reporter = await createErrorReporter({ dsn: DSN, transport });
    reporter.capture(new Error('first'), { requestId: 'req-1' });
    reporter.capture(new Error('second'));
    await reporter.flush(2000);
    expect(events.map((e) => e.tags ?? {})).toEqual([{ request_id: 'req-1' }, {}]);
  });
});
