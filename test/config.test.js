import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';

const ROOT = '/srv/dailypage';

describe('loadConfig', () => {
  it('falls back to the historical defaults with an empty environment', () => {
    expect(loadConfig({}, ROOT)).toEqual({
      port: 5174,
      host: undefined,
      logLevel: 'info',
      dataFile: path.join(ROOT, 'data', 'books.json'),
      uploadDir: path.join(ROOT, 'uploads'),
      uploadsPerMinute: 10,
      sentry: { dsn: undefined, environment: 'production' },
    });
  });

  it('reads every supported variable', () => {
    const config = loadConfig(
      {
        PORT: '8080',
        HOST: '127.0.0.1',
        LOG_LEVEL: 'debug',
        DATA_DIR: '/var/lib/dailypage',
        UPLOAD_DIR: 'tmp/uploads',
        UPLOADS_PER_MINUTE: '3',
        SENTRY_DSN: 'https://public@o1.ingest.sentry.io/2',
        SENTRY_ENVIRONMENT: 'staging',
      },
      ROOT,
    );
    expect(config).toEqual({
      port: 8080,
      host: '127.0.0.1',
      logLevel: 'debug',
      dataFile: '/var/lib/dailypage/books.json',
      uploadDir: path.join(ROOT, 'tmp', 'uploads'),
      uploadsPerMinute: 3,
      sentry: { dsn: 'https://public@o1.ingest.sentry.io/2', environment: 'staging' },
    });
  });

  it('treats an empty variable as unset', () => {
    expect(loadConfig({ PORT: '', LOG_LEVEL: '' }, ROOT)).toMatchObject({
      port: 5174,
      logLevel: 'info',
    });
  });

  it('ignores unrelated variables', () => {
    expect(loadConfig({ PATH: '/usr/bin', HOME: '/root' }, ROOT).port).toBe(5174);
  });

  it('names every invalid variable in one error', () => {
    expect(() => loadConfig({ PORT: 'eighty', LOG_LEVEL: 'loud' }, ROOT)).toThrow(
      /Invalid environment: PORT: .*; LOG_LEVEL: /,
    );
  });

  it('rejects an upload limit below one', () => {
    expect(() => loadConfig({ UPLOADS_PER_MINUTE: '0' }, ROOT)).toThrow(/UPLOADS_PER_MINUTE/);
  });

  it('rejects a Sentry DSN that is not a URL', () => {
    expect(() => loadConfig({ SENTRY_DSN: 'public@sentry' }, ROOT)).toThrow(/SENTRY_DSN/);
  });

  it('rejects a port outside the TCP range', () => {
    expect(() => loadConfig({ PORT: '70000' }, ROOT)).toThrow(/PORT/);
    expect(() => loadConfig({ PORT: '0' }, ROOT)).toThrow(/PORT/);
  });
});
