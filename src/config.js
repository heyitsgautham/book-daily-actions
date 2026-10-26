// Server settings read from environment variables. Every variable is optional
// and falls back to the value the server always used, so `npm start` with no
// environment behaves exactly as before. Bad values fail at startup with one
// message that names each problem, instead of surfacing later as odd behavior.

import path from 'node:path';
import { z } from 'zod';

export const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'];

const envSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(5174),
  // Unset means every interface, IPv4 and IPv6, as Node's listen() does.
  HOST: z.string().min(1).optional(),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
  DATA_DIR: z.string().min(1).optional(),
  UPLOAD_DIR: z.string().min(1).optional(),
  // Parsing a PDF holds the event loop, so uploads are capped per client.
  UPLOADS_PER_MINUTE: z.coerce.number().int().min(1).max(1000).default(10),
  // Unset keeps error reporting off. A typo fails at startup, not silently.
  SENTRY_DSN: z.url().optional(),
  SENTRY_ENVIRONMENT: z.string().min(1).default('production'),
});

export function loadConfig(env = process.env, root = process.cwd()) {
  // An empty variable (PORT= in a .env file) means "use the default".
  const present = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== ''));
  const result = envSchema.safeParse(present);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment: ${problems}`);
  }
  const { PORT, HOST, LOG_LEVEL, DATA_DIR, UPLOAD_DIR, UPLOADS_PER_MINUTE } = result.data;
  const { SENTRY_DSN, SENTRY_ENVIRONMENT } = result.data;
  return {
    port: PORT,
    host: HOST,
    logLevel: LOG_LEVEL,
    dataFile: path.resolve(root, DATA_DIR ?? 'data', 'books.json'),
    uploadDir: path.resolve(root, UPLOAD_DIR ?? 'uploads'),
    uploadsPerMinute: UPLOADS_PER_MINUTE,
    sentry: { dsn: SENTRY_DSN, environment: SENTRY_ENVIRONMENT },
  };
}
