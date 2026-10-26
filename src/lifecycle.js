// Starting and stopping the HTTP server, kept out of server.js so tests can
// drive them with a real socket and a fake process.exit.

/**
 * Listens on the configured port and resolves once the socket is bound.
 * A port that is already taken rejects with a message that says so, instead
 * of crashing on an unhandled 'error' event with a stack trace.
 *
 * @param {import('express').Express} app
 * @param {{ port: number, host?: string }} address
 * @returns {Promise<import('node:http').Server>}
 */
export function listen(app, { port, host }) {
  return new Promise((resolve, reject) => {
    // The options form lets an unset host mean every interface.
    const server = app.listen({ port, host });
    server.once('listening', () => resolve(server));
    server.once('error', (/** @type {NodeJS.ErrnoException} */ err) => {
      if (err.code === 'EADDRINUSE') {
        reject(new Error(`Port ${port} is already in use. Stop the other server or set PORT.`));
      } else {
        reject(err);
      }
    });
  });
}

/**
 * Returns a signal handler that stops accepting connections, lets in-flight
 * requests finish, sends any error reports still queued, and exits 0. If the
 * requests take longer than graceMs it exits 1.
 *
 * @param {import('node:http').Server} server
 * @param {import('pino').Logger} logger
 * @param {{
 *   exit?: (code: number) => void,
 *   graceMs?: number,
 *   reporter?: import('./types.js').ErrorReporter,
 *   flushMs?: number,
 * }} [options]
 */
export function shutdownHandler(
  server,
  logger,
  { exit = process.exit, graceMs = 10_000, reporter, flushMs = 2000 } = {},
) {
  return (/** @type {string} */ signal) => {
    logger.info({ signal }, 'shutting down');
    server.close(() => {
      // A 500 answered just before docker stop is still in the send queue.
      if (!reporter?.enabled) return exit(0);
      reporter.flush(flushMs).then(
        () => exit(0),
        () => exit(0),
      );
    });
    setTimeout(() => {
      logger.error({ graceMs }, 'requests still open after the grace period, exiting');
      exit(1);
    }, graceMs).unref();
  };
}

/**
 * Logs an uncaught exception or unhandled rejection as one fatal JSON line,
 * reports it when error reporting is on, then exits 1. Without this Node prints a bare stack trace to stderr, which
 * log shippers reading JSON lines drop or split.
 *
 * @param {import('pino').Logger} logger
 * @param {{
 *   proc?: NodeJS.EventEmitter,
 *   exit?: (code: number) => void,
 *   reporter?: import('./types.js').ErrorReporter,
 *   flushMs?: number,
 * }} [options]
 */
export function logCrashes(
  logger,
  { proc = process, exit = process.exit, reporter, flushMs = 2000 } = {},
) {
  /** @param {unknown} err @param {string} message */
  const crash = (err, message) => {
    logger.fatal({ err }, message);
    if (!reporter?.enabled) return exit(1);
    // The event is sent in the background, so wait for it, but never longer
    // than flushMs: a crashed process must not hang on the network.
    reporter.capture(err, { crash: message });
    reporter.flush(flushMs).then(
      () => exit(1),
      () => exit(1),
    );
  };
  proc.on('uncaughtException', (err) => crash(err, 'uncaught exception'));
  proc.on('unhandledRejection', (reason) => crash(reason, 'unhandled promise rejection'));
}
