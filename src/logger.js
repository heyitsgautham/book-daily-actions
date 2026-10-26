// One pino logger for the process. Output is newline-delimited JSON on stdout,
// which `docker logs` and most log shippers read as-is. Pipe through
// `npx pino-pretty` for a readable local view.

import pino from 'pino';

/**
 * @param {{ level?: string, destination?: pino.DestinationStream }} [options]
 * @returns {pino.Logger}
 */
export function createLogger({ level = 'info', destination } = {}) {
  return pino({ level, base: { service: 'dailypage' } }, destination);
}
