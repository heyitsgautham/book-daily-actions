// Sends server errors to Sentry when SENTRY_DSN is set. Without a DSN every
// call is a no-op and the SDK is never loaded, so a default install makes no
// network calls.
//
// The SDK runs with its default integrations off. The server already logs
// crashes and exits on its own (src/lifecycle.js), and Sentry's handlers would
// change that exit path, so Sentry is only told about errors, never in charge
// of them.

/** @type {import('./types.js').ErrorReporter} */
export const noopReporter = Object.freeze({
  enabled: false,
  capture() {},
  async flush() {
    return true;
  },
});

/**
 * @typedef {object} ErrorReporterOptions
 * @property {string} [dsn] Sentry DSN. Unset turns reporting off.
 * @property {string} [environment] Shown in Sentry as the environment, such as production
 * @property {string} [release] Shown in Sentry as the release, such as dailypage@0.2.0
 * @property {any} [transport] Replaces the HTTP transport. Tests use it to record envelopes.
 */

/**
 * @param {ErrorReporterOptions} options
 * @param {{ loadSdk?: () => Promise<typeof import('@sentry/node')> }} [deps]
 * @returns {Promise<import('./types.js').ErrorReporter>}
 */
export async function createErrorReporter(
  { dsn, environment, release, transport },
  { loadSdk = () => import('@sentry/node') } = {},
) {
  if (!dsn) return noopReporter;
  const Sentry = await loadSdk();
  Sentry.init({
    dsn,
    environment,
    release,
    defaultIntegrations: false,
    // Errors only. No performance tracing, and no IP addresses, cookies or
    // request bodies, since uploads are people's books.
    tracesSampleRate: 0,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    ...(transport ? { transport } : {}),
  });
  return {
    enabled: true,
    capture(err, { requestId, ...extra } = {}) {
      Sentry.withScope((scope) => {
        if (requestId) scope.setTag('request_id', requestId);
        scope.setExtras(extra);
        Sentry.captureException(err);
      });
    },
    // Resolves false when events are still queued after timeoutMs.
    flush(timeoutMs = 2000) {
      return Sentry.flush(timeoutMs);
    },
  };
}
