// Express app factory. Everything with side effects (storage, upload folder,
// PDF parser, clock) is passed in, so tests can run the real routes against a
// temporary directory.

import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import multer from 'multer';
import { pinoHttp } from 'pino-http';
import { computeStats, createBook, pickToday, setTried } from './books.js';
import { ShelfReadError } from './bookStore.js';
import { extractActions, guessTitle } from './extract.js';
import { createLogger } from './logger.js';
import { noopReporter } from './errorReporter.js';
import { createMetrics } from './metrics.js';
import {
  ValidationError,
  looksLikePdf,
  parseOrThrow,
  triedBodySchema,
  uploadFieldsSchema,
} from './validation.js';
import { PdfReadError, parsePdfBuffer } from './pdf.js';

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

// The web client loads only its own files plus Google Fonts, and builds its
// markup with style attributes, hence 'unsafe-inline' for styles but never
// for scripts. The server usually runs over plain HTTP on a laptop or LAN,
// so helmet's upgrade-insecure-requests and HSTS are left off: on a LAN
// address they would send the browser to an HTTPS port nothing listens on.
export const CONTENT_SECURITY_POLICY = {
  useDefaults: true,
  directives: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    fontSrc: ["'self'", 'https://fonts.gstatic.com'],
    imgSrc: ["'self'", 'data:'],
    connectSrc: ["'self'"],
    objectSrc: ["'none'"],
    frameAncestors: ["'none'"],
    upgradeInsecureRequests: null,
  },
};

// A caller's X-Request-Id is reused when it is short and plain, so a proxy's
// id lines up with ours. Anything else gets a fresh UUID.
const REQUEST_ID = /^[\w.:-]{1,128}$/;

/**
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 */
export function requestId(req, res) {
  const incoming = req.headers['x-request-id'];
  const id = typeof incoming === 'string' && REQUEST_ID.test(incoming) ? incoming : randomUUID();
  res.setHeader('X-Request-Id', id);
  return id;
}

/**
 * @typedef {object} AppOptions
 * @property {import('./types.js').BookStore} store
 * @property {string} uploadDir
 * @property {string} [staticDir] Folder served at /, omitted in tests
 * @property {(buf: Buffer) => Promise<import('./types.js').ParsedPdf>} [parsePdf]
 * @property {() => Date} [now]
 * @property {import('pino').Logger} [logger]
 * @property {number} [maxUploadBytes]
 * @property {number} [uploadsPerMinute] PDF uploads one client may start per minute
 * @property {import('./types.js').Metrics} [metrics]
 * @property {import('./types.js').ErrorReporter} [errorReporter] Gets every error answered with a 500
 */

/**
 * @param {AppOptions} options
 * @returns {import('express').Express}
 */
export function createApp({
  store,
  uploadDir,
  staticDir,
  parsePdf = parsePdfBuffer,
  now = () => new Date(),
  logger = createLogger({ level: 'silent' }),
  maxUploadBytes = MAX_UPLOAD_BYTES,
  uploadsPerMinute = 10,
  metrics = createMetrics(),
  errorReporter = noopReporter,
}) {
  fs.mkdirSync(uploadDir, { recursive: true });
  const startedAt = Date.now();

  const app = express();
  app.disable('x-powered-by');
  app.use(
    helmet({ contentSecurityPolicy: CONTENT_SECURITY_POLICY, strictTransportSecurity: false }),
  );
  app.use(
    pinoHttp({
      logger,
      genReqId: requestId,
      // Health probes and metric scrapes hit these every few seconds.
      autoLogging: { ignore: (req) => req.url === '/healthz' || req.url === '/metrics' },
    }),
  );
  app.use(metrics.middleware);
  app.use(express.json({ limit: '2mb' }));
  if (staticDir) app.use(express.static(staticDir));

  const upload = multer({
    dest: uploadDir,
    limits: { fileSize: maxUploadBytes },
  });

  // Liveness and readiness in one: the process is up and the shelf file is
  // writable and parses. Docker's HEALTHCHECK and compose both call this.
  app.get('/healthz', (req, res) => {
    try {
      fs.accessSync(store.file, fs.constants.R_OK | fs.constants.W_OK);
    } catch (err) {
      req.log.error({ err }, 'shelf file not accessible');
      return res.status(503).json({ status: 'error', error: 'Shelf file not accessible' });
    }
    try {
      store.load();
    } catch (err) {
      req.log.error({ err }, 'shelf file unreadable');
      return res.status(503).json({ status: 'error', error: 'Shelf file is not valid JSON' });
    }
    res.json({ status: 'ok', uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000) });
  });

  // Express 5 passes a rejected promise to the JSON error handler. Collect
  // first, so a failure never leaves the Prometheus content type set on it.
  app.get('/metrics', async (req, res) => {
    const body = await metrics.registry.metrics();
    res.set('Content-Type', metrics.registry.contentType).send(body);
  });

  // Counts every upload attempt once answered, including ones multer rejects
  // before the handler runs, such as a file over the size limit.
  /** @type {import('express').RequestHandler} */
  const countUpload = (req, res, next) => {
    res.on('finish', () => {
      const status = res.statusCode;
      metrics.upload(status < 400 ? 'added' : status < 500 ? 'rejected' : 'failed');
    });
    next();
  };

  /** @type {import('express').RequestHandler} */
  const addBook = async (req, res, next) => {
    if (!req.file) return res.status(400).json({ error: 'No PDF uploaded' });
    try {
      const fields = parseOrThrow(uploadFieldsSchema, req.body);
      const buf = fs.readFileSync(req.file.path);
      if (!looksLikePdf(buf)) {
        throw new ValidationError([{ path: [], message: 'File is not a PDF' }], 415);
      }
      const parsed = await parsePdf(buf);
      const title =
        fields.title ||
        (parsed.info && parsed.info.Title) ||
        guessTitle(req.file.originalname, parsed.text);
      const author = fields.author || (parsed.info && parsed.info.Author) || '';

      const actions = extractActions(parsed.text || '');
      if (!actions.length) {
        return res.status(422).json({ error: 'Could not extract actions from this PDF.' });
      }

      const book = createBook({ title, author, pages: parsed.numpages, actions, now: now() });
      req.log.info({ bookId: book.id, actions: actions.length }, 'book added');

      const books = store.load();
      books.unshift(book);
      store.save(books);
      res.json(book);
    } catch (err) {
      if (err instanceof ValidationError) {
        return res.status(err.status).json({ error: err.message });
      }
      if (err instanceof ShelfReadError) return next(err);
      if (err instanceof PdfReadError) {
        req.log.warn({ err, file: req.file.originalname }, 'unreadable PDF');
        return res.status(err.status).json({ error: err.message });
      }
      req.log.error({ err, file: req.file.originalname }, 'PDF processing failed');
      errorReporter.capture(err, { requestId: String(req.id), route: 'POST /api/books' });
      res.status(500).json({ error: 'Failed to process PDF', requestId: req.id });
    } finally {
      // The upload is only needed while parsing, whatever the outcome.
      fs.rm(req.file.path, { force: true }, () => {});
    }
  };
  // busboy reports a truncated or garbled multipart body as a plain Error with
  // no code, such as "Unexpected end of form". That is the client's fault, so
  // it becomes a 400. Disk errors while saving the file carry a code and stay 500s.
  const receivePdf = upload.single('pdf');
  /** @type {import('express').RequestHandler} */
  const parseUpload = (req, res, next) => {
    receivePdf(req, res, (/** @type {any} */ err) => {
      if (err && !(err instanceof multer.MulterError) && !err.code && !err.status) {
        err.status = 400;
        err.message = `Malformed upload: ${err.message}`;
      }
      next(err);
    });
  };
  // Each upload is parsed in-process, so a client looping on POST /api/books
  // would starve every other request. The limit runs before multer, so a
  // refused upload is never written to disk.
  const uploadLimit = rateLimit({
    windowMs: 60_000,
    limit: uploadsPerMinute,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) => {
      req.log.warn({ limit: uploadsPerMinute }, 'upload rate limit hit');
      res.status(429).json({ error: 'Too many uploads. Wait a minute and try again.' });
    },
  });
  app.post('/api/books', countUpload, uploadLimit, parseUpload, addBook);

  app.get('/api/books', (req, res) => {
    res.json(store.load());
  });

  app.get('/api/books/:id', (req, res) => {
    const book = store.load().find((b) => b.id === req.params.id);
    if (!book) return res.status(404).json({ error: 'Not found' });
    res.json(book);
  });

  app.delete('/api/books/:id', (req, res) => {
    const books = store.load();
    store.save(books.filter((b) => b.id !== req.params.id));
    res.json({ ok: true });
  });

  app.post('/api/books/:id/actions/:actionId/tried', (req, res) => {
    const { undo } = parseOrThrow(triedBodySchema, req.body);
    const books = store.load();
    const book = books.find((b) => b.id === req.params.id);
    if (!book) return res.status(404).json({ error: 'Not found' });
    const action = book.actions.find((a) => a.id === req.params.actionId);
    if (!action) return res.status(404).json({ error: 'Action not found' });

    setTried(action, { undo, now: now() });
    store.save(books);
    res.json(action);
  });

  app.get('/api/today', (req, res) => {
    res.json(pickToday(store.load(), now()));
  });

  app.get('/api/stats', (req, res) => {
    res.json(computeStats(store.load()));
  });

  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Unknown API route' });
  });

  // Errors thrown or passed to next() by middleware end up here, so clients
  // always get JSON instead of Express's default HTML error page.
  /** @type {import('express').ErrorRequestHandler} */
  const sendError = (err, req, res, _next) => {
    if (err instanceof multer.MulterError) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      const error =
        err.code === 'LIMIT_FILE_SIZE'
          ? `PDF is larger than ${Math.floor(maxUploadBytes / (1024 * 1024))} MB`
          : err.code === 'LIMIT_UNEXPECTED_FILE'
            ? 'Send the PDF in a form field named "pdf"'
            : err.message;
      return res.status(status).json({ error });
    }
    if (err.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Request body is not valid JSON' });
    }
    if (err.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request body is too large' });
    }
    if (err instanceof ShelfReadError) {
      req.log.error({ err }, 'shelf file unreadable');
      // A damaged books.json needs someone to fix the file, so it is
      // reported even though the answer is a 503 rather than a 500.
      errorReporter.capture(err, { requestId: String(req.id), route: `${req.method} ${req.path}` });
      return res.status(err.status).json({ error: err.message });
    }
    if (err.status >= 400 && err.status < 500) {
      return res.status(err.status).json({ error: err.message });
    }
    req.log.error({ err }, 'unhandled error');
    metrics.unhandledError();
    errorReporter.capture(err, { requestId: String(req.id), route: `${req.method} ${req.path}` });
    res.status(500).json({ error: 'Internal server error', requestId: req.id });
  };
  app.use(sendError);

  return app;
}
