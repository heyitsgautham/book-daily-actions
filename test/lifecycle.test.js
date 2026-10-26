import { EventEmitter } from 'node:events';
import net from 'node:net';
import { Writable } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { listen, logCrashes, shutdownHandler } from '../src/lifecycle.js';
import { createLogger } from '../src/logger.js';
import { makeTestApp } from './helpers/tmpApp.js';

let ctx;
const toClose = [];
afterEach(async () => {
  vi.useRealTimers();
  for (const s of toClose.splice(0)) await new Promise((r) => s.close(() => r()));
  ctx?.cleanup();
});

function quietLogger() {
  const lines = [];
  const destination = new Writable({
    write(chunk, _enc, done) {
      lines.push(...chunk.toString().trim().split('\n').map(JSON.parse));
      done();
    },
  });
  return { logger: createLogger({ level: 'info', destination }), lines };
}

describe('listen', () => {
  it('resolves with a bound server', async () => {
    ctx = makeTestApp();
    const server = await listen(ctx.app, { port: 0, host: '127.0.0.1' });
    toClose.push(server);
    const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
    const res = await fetch(`http://127.0.0.1:${port}/healthz`);
    expect(res.status).toBe(200);
  });

  it('rejects with a plain message when the port is taken', async () => {
    const blocker = net.createServer();
    await new Promise((r) => blocker.listen(0, '127.0.0.1', () => r()));
    toClose.push(blocker);
    const { port } = /** @type {import('node:net').AddressInfo} */ (blocker.address());

    ctx = makeTestApp();
    await expect(listen(ctx.app, { port, host: '127.0.0.1' })).rejects.toThrow(
      `Port ${port} is already in use. Stop the other server or set PORT.`,
    );
  });
});

describe('listen errors', () => {
  it('passes other listen errors through unchanged', async () => {
    ctx = makeTestApp();
    // 203.0.113.0/24 is reserved for documentation, so no interface owns it.
    await expect(listen(ctx.app, { port: 0, host: '203.0.113.1' })).rejects.toMatchObject({
      code: 'EADDRNOTAVAIL',
    });
  });
});

describe('shutdownHandler', () => {
  it('closes the server and exits 0', async () => {
    ctx = makeTestApp();
    const server = await listen(ctx.app, { port: 0, host: '127.0.0.1' });
    const { logger, lines } = quietLogger();
    const exited = new Promise((resolve) => {
      shutdownHandler(server, logger, { exit: resolve })('SIGTERM');
    });
    expect(await exited).toBe(0);
    expect(server.listening).toBe(false);
    expect(lines[0]).toMatchObject({ msg: 'shutting down', signal: 'SIGTERM' });
  });

  it('sends queued error reports before exiting 0', async () => {
    const { logger } = quietLogger();
    const server = /** @type {any} */ ({ close: (done) => done() });
    const exit = vi.fn();
    let finishFlush;
    const reporter = {
      enabled: true,
      capture: vi.fn(),
      flush: vi.fn(() => new Promise((resolve) => (finishFlush = resolve))),
    };
    shutdownHandler(server, logger, { exit, reporter, flushMs: 300 })('SIGTERM');
    expect(reporter.flush).toHaveBeenCalledWith(300);
    expect(exit).not.toHaveBeenCalled();
    finishFlush(true);
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(0));
  });

  it('still exits 0 when sending the queued reports fails', async () => {
    const { logger } = quietLogger();
    const server = /** @type {any} */ ({ close: (done) => done() });
    const exit = vi.fn();
    const reporter = {
      enabled: true,
      capture: vi.fn(),
      flush: vi.fn(async () => {
        throw new Error('network down');
      }),
    };
    shutdownHandler(server, logger, { exit, reporter })('SIGTERM');
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(0));
  });

  it('exits 1 when requests outlast the grace period', async () => {
    vi.useFakeTimers();
    const { logger, lines } = quietLogger();
    const server = /** @type {any} */ ({ close: vi.fn() });
    const exit = vi.fn();
    shutdownHandler(server, logger, { exit, graceMs: 500 })('SIGINT');
    expect(exit).not.toHaveBeenCalled();
    vi.advanceTimersByTime(500);
    expect(exit).toHaveBeenCalledWith(1);
    expect(lines.at(-1).msg).toBe('requests still open after the grace period, exiting');
  });
});

describe('logCrashes', () => {
  it('logs an uncaught exception as fatal JSON and exits 1', () => {
    const { logger, lines } = quietLogger();
    const proc = new EventEmitter();
    const exit = vi.fn();
    logCrashes(logger, { proc, exit });
    proc.emit('uncaughtException', new Error('boom'));
    expect(lines[0]).toMatchObject({
      level: 60,
      msg: 'uncaught exception',
      err: { message: 'boom' },
    });
    expect(exit).toHaveBeenCalledWith(1);
  });

  it('logs an unhandled rejection the same way', () => {
    const { logger, lines } = quietLogger();
    const proc = new EventEmitter();
    const exit = vi.fn();
    logCrashes(logger, { proc, exit });
    proc.emit('unhandledRejection', new Error('lost promise'));
    expect(lines[0]).toMatchObject({
      level: 60,
      msg: 'unhandled promise rejection',
      err: { message: 'lost promise' },
    });
    expect(exit).toHaveBeenCalledWith(1);
  });

  it('reports the crash and waits for the report before exiting', async () => {
    const { logger } = quietLogger();
    const proc = new EventEmitter();
    const exit = vi.fn();
    let finishFlush;
    const reporter = {
      enabled: true,
      capture: vi.fn(),
      flush: vi.fn(() => new Promise((resolve) => (finishFlush = resolve))),
    };
    logCrashes(logger, { proc, exit, reporter, flushMs: 500 });
    const boom = new Error('boom');
    proc.emit('uncaughtException', boom);
    expect(reporter.capture).toHaveBeenCalledWith(boom, { crash: 'uncaught exception' });
    expect(reporter.flush).toHaveBeenCalledWith(500);
    expect(exit).not.toHaveBeenCalled();
    finishFlush(true);
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(1));
  });

  it('still exits 1 when sending the crash report fails', async () => {
    const { logger } = quietLogger();
    const proc = new EventEmitter();
    const exit = vi.fn();
    const reporter = {
      enabled: true,
      capture: vi.fn(),
      flush: vi.fn(async () => {
        throw new Error('network down');
      }),
    };
    logCrashes(logger, { proc, exit, reporter });
    proc.emit('unhandledRejection', new Error('lost promise'));
    await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(1));
  });
});
