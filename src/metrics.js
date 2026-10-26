// Prometheus metrics for the HTTP server, served at GET /metrics.
// Each app gets its own registry, so tests can build many apps side by side.

import client from '@prometheus-io/client';

/**
 * @param {{ processMetrics?: boolean }} [options]
 * @returns {import('./types.js').Metrics}
 */
export function createMetrics({ processMetrics = false } = {}) {
  const registry = new client.Registry();
  registry.setDefaultLabels({ service: 'dailypage' });
  // CPU, memory, event loop lag and GC. server.js turns these on; tests leave
  // them off so they do not start an event loop monitor per app.
  if (processMetrics) client.collectDefaultMetrics({ register: registry });

  const requests = new client.Counter({
    name: 'http_requests_total',
    help: 'HTTP requests by method, route and status code',
    labelNames: ['method', 'route', 'status'],
    registers: [registry],
  });
  const duration = new client.Histogram({
    name: 'http_request_duration_seconds',
    help: 'HTTP request duration in seconds by method and route',
    labelNames: ['method', 'route'],
    // Uploads parse whole books, so the top buckets reach well past a second.
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30],
    registers: [registry],
  });
  const uploads = new client.Counter({
    name: 'dailypage_uploads_total',
    help: 'PDF uploads by outcome: added, rejected (bad input) or failed (server error)',
    labelNames: ['outcome'],
    registers: [registry],
  });
  const errors = new client.Counter({
    name: 'dailypage_unhandled_errors_total',
    help: 'Errors that reached the JSON error handler as a 500',
    registers: [registry],
  });

  return {
    registry,

    // Records every request once its response finishes. The route label is
    // the matched Express pattern, such as /api/books/:id, never the raw URL,
    // so ids cannot grow the number of series.
    middleware(req, res, next) {
      const end = duration.startTimer();
      res.on('finish', () => {
        let route;
        if (req.route) route = req.baseUrl + req.route.path;
        else route = res.statusCode === 404 ? 'unmatched' : 'static';
        end({ method: req.method, route });
        requests.inc({ method: req.method, route, status: res.statusCode });
      });
      next();
    },

    upload(outcome) {
      uploads.inc({ outcome });
    },

    unhandledError() {
      errors.inc();
    },
  };
}
