import fs from 'node:fs';
import path from 'node:path';
import { createApp } from './src/app.js';
import { createBookStore } from './src/bookStore.js';
import { loadConfig } from './src/config.js';
import { createErrorReporter } from './src/errorReporter.js';
import { listen, logCrashes, shutdownHandler } from './src/lifecycle.js';
import { createLogger } from './src/logger.js';
import { createMetrics } from './src/metrics.js';

const ROOT = import.meta.dirname;

let config;
try {
  config = loadConfig(process.env, ROOT);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}

const logger = createLogger({ level: config.logLevel });
const errorReporter = await createErrorReporter({
  ...config.sentry,
  release: `dailypage@${JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version}`,
});
logCrashes(logger, { reporter: errorReporter });
if (errorReporter.enabled) {
  logger.info({ environment: config.sentry.environment }, 'reporting errors to Sentry');
}

const app = createApp({
  store: createBookStore(config.dataFile),
  uploadDir: config.uploadDir,
  uploadsPerMinute: config.uploadsPerMinute,
  staticDir: path.join(ROOT, 'public'),
  logger,
  metrics: createMetrics({ processMetrics: true }),
  errorReporter,
});

let server;
try {
  server = await listen(app, { port: config.port, host: config.host });
} catch (err) {
  logger.fatal({ err }, err instanceof Error ? err.message : 'could not start the server');
  process.exit(1);
}
logger.info(
  { port: config.port, host: config.host ?? 'all interfaces', dataFile: config.dataFile },
  `DailyPage listening on http://localhost:${config.port}`,
);

// docker stop sends SIGTERM. Finish in-flight requests, then exit.
const shutdown = shutdownHandler(server, logger, { reporter: errorReporter });
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, shutdown);
