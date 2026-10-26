# DailyPage

DailyPage turns a book into small things you can try today.
You give it a PDF, it pulls out action sentences, and it serves one a day until you have tried them all.

The repo holds three clients that share that idea.

| Folder | What it is | Where books live |
|---|---|---|
| `server.js`, `src/`, `public/` | Node and Express web app with a JSON API | `data/books.json` on the server |
| `public-mobile/`, `capacitor-app/` | Capacitor Android app, plain JavaScript, no build step | `localStorage` and IndexedDB on the phone |
| `kotlin-app/` | Native Android rewrite in Kotlin and Jetpack Compose | Room database on the phone |

The web server picks actions with a heuristic sentence scorer and needs no API key.
The two Android apps embed book passages with Gemini and ask it to write the day's actions, using a key the user pastes in.

## Requirements

- Node.js 22.13 or newer (CI runs 22 and 24)
- npm 10 or newer
- Google Chrome, only for `npm run test:e2e`
- Docker with Compose v2, only for the container setup
- Android Studio or the Android SDK with JDK 21, only for the Android apps

## Install

```bash
git clone https://github.com/heyitsgautham/book-daily-actions.git
cd book-daily-actions
npm ci
```

## Run the web app

```bash
npm start
```

Open http://localhost:5174, drop in a PDF, and the shelf fills with five actions from it.
`npm start` loads `.env` when one exists, so copy `.env.example` to `.env` to change any setting.
Logs go to stdout as one JSON object per line.
Pipe them through `npx pino-pretty` if you want them readable.

### Configuration

The server reads these variables in `src/config.js`.
Each one is optional, and a bad value stops startup with a message naming it.

| Variable | Default | What it does |
|---|---|---|
| `PORT` | `5174` | HTTP port |
| `HOST` | every interface | Address to bind, for example `127.0.0.1` |
| `LOG_LEVEL` | `info` | `fatal`, `error`, `warn`, `info`, `debug`, `trace` or `silent` |
| `DATA_DIR` | `data` | Folder holding `books.json` |
| `UPLOAD_DIR` | `uploads` | Folder for PDFs while they parse, emptied after each upload |
| `UPLOADS_PER_MINUTE` | `10` | PDF uploads one client may start per minute, 1 to 1000, past which it gets 429 |
| `SENTRY_DSN` | unset, reporting off | Sentry project DSN, which turns on error reporting as described under Observability |
| `SENTRY_ENVIRONMENT` | `production` | Environment name Sentry files the errors under |
| `TZ` | the machine's zone | IANA zone such as `Asia/Kolkata`, whose midnight starts a new day for today's pick and tried dates |

Node itself reads `TZ`, so leave it unset rather than empty, since an empty `TZ` means UTC.
`GEMINI_API_KEY` and `GEMINI_BASE` in `.env.example` are read only by `scripts/build-seeds.mjs`, never by the server.

## Run with Docker

```bash
docker compose up --build
```

Compose builds the image from `Dockerfile`, publishes port 5174, and keeps the shelf on the `dailypage-data` volume.
The image runs as the `node` user and polls `GET /healthz` as its health check.
Set `PORT`, `LOG_LEVEL` or `TZ` in `.env` to change them for compose.
The container runs on UTC unless `TZ` is set.

## Test

```bash
npm test               # all tests once
npm run test:coverage  # same, with a coverage report and thresholds
npm run test:watch     # rerun on change
npm run test:e2e       # Playwright drives the web app in Chrome
```

The suite uses Vitest and Supertest.
Route tests run the real Express app against a temporary folder, and PDF tests build small PDFs in memory, so no book files are needed.
`test:coverage` fails if coverage of `src/` or the web client's `public/dates.js` and `public/text.js` drops below 90% of lines, functions and statements or 85% of branches.
It also measures the Capacitor app's plan state and services in `public-mobile/src/state/` and `public-mobile/src/services/`, and fails below 90% of lines and statements, 85% of functions or 80% of branches there.
The services that only wrap device APIs, `pdf.js`, `sfx.js`, `voice.js` and `theme.js`, are left out and checked on a phone.
Tests under `test/mobile/` import the Android app's browser modules directly and stub `fetch` and `localStorage`.
`test:e2e` drives both browser clients in your installed Google Chrome with Playwright.
The `web` project starts the real server on port 5175 with a throwaway shelf and covers uploading, marking an action tried, removing a book and refusing a non-PDF.
The `mobile` project serves `public-mobile/` on port 5176 at phone size and covers installing the starter book in onboarding, the Stats tab and the Profile settings.

The Kotlin app has its own JVM unit tests and one instrumented test.
Most unit tests are plain JUnit with MockK and Turbine, and the DataStore settings and the Profile screen run on Robolectric.
They need the Android SDK.
CI runs the unit tests with Kover line coverage and builds the debug APK on every push, and the instrumented test needs a device or emulator, so it stays local.
Kover leaves composables, the theme, Android entry points and Room's generated code out of the measure, since JVM tests cannot run them, and fails the build below the `minBound` in `app/build.gradle.kts`.

```bash
cd kotlin-app
./gradlew :app:ktlintCheck          # ktlint, rules in .editorconfig
./gradlew :app:ktlintFormat         # fix what it can
./gradlew :app:testDebugUnitTest
./gradlew :app:koverVerifyDebug     # fails under the coverage floor
./gradlew :app:koverHtmlReportDebug # report in app/build/reports/kover/htmlDebug/
```

## Lint, typecheck and format

```bash
npm run lint          # ESLint, zero warnings allowed
npm run typecheck     # tsc in strict mode over server.js and src/, using JSDoc types
npm run format:check  # Prettier check
npm run format        # Prettier write
```

The server is plain JavaScript with JSDoc annotations.
`jsconfig.json` turns on `checkJs` and `strict`, `src/types.d.ts` holds the shared shapes such as `Book` and `Action`.
Prettier owns the JavaScript.
Markdown, HTML and CSS are formatted by hand.

## API

All responses are JSON.
Errors come back as `{ "error": "message" }` with a 4xx or 5xx status.
Every response carries an `X-Request-Id` header, and each log line for that request has the same id under `req.id`.
The server reuses a caller's `X-Request-Id` when it is 1 to 128 letters, digits or `_.:-`, and makes a UUID otherwise.
A 500 body also includes `requestId`, so a user can quote it when reporting a failure.

| Method | Path | What it does |
|---|---|---|
| GET | `/healthz` | `200 {status: "ok"}` while the shelf file is readable and writable, `503` otherwise |
| GET | `/metrics` | Prometheus text format, see below |
| GET | `/api/books` | All books, newest first |
| POST | `/api/books` | Multipart upload with field `pdf`, plus optional `title` and `author` |
| GET | `/api/books/:id` | One book |
| DELETE | `/api/books/:id` | Remove a book |
| POST | `/api/books/:id/actions/:actionId/tried` | Mark an action tried today, or send `{"undo": true}` to undo |
| GET | `/api/today` | Today's pick, rotating by day of year, or `null` on an empty shelf |
| GET | `/api/stats` | Counts of books, actions, tried actions, sessions and active days |

`POST /api/books` answers 400 for a missing file, a file under a field other than `pdf`, a truncated multipart body or a title over 300 characters, 413 for a PDF over 50 MB, 415 for a file without a `%PDF-` header, 422 for a damaged or password-protected PDF or one whose text has no usable sentences, and 429 once a client has started `UPLOADS_PER_MINUTE` uploads in the last minute.

## Observability

| Signal | Where | What it tells you |
|---|---|---|
| Health | `GET /healthz` | 503 when the shelf file is missing, unwritable or not valid JSON, used by the Docker health check |
| Metrics | `GET /metrics` | request rates, latency, upload outcomes and 500s, in Prometheus format |
| Logs | stdout | one JSON object per line from pino, with `service`, `req.id`, method, URL, status and duration |
| Request ids | `X-Request-Id` header | ties a response, its log lines and a 500 body's `requestId` together |
| Crashes | stdout | an uncaught exception or unhandled rejection is logged at `fatal` level before the process exits 1 |
| Error tracking | Sentry, when `SENTRY_DSN` is set | every 500, a damaged shelf file and every crash, tagged with the request id, as described below |
| Startup | stderr, stdout | a bad environment variable prints one line naming it to stderr, a port already in use is logged at `fatal`, and both exit 1 |

### Metrics

`GET /metrics` serves these series, each labeled `service="dailypage"`.

| Series | Labels | What it counts |
|---|---|---|
| `http_requests_total` | `method`, `route`, `status` | Requests, where `route` is the Express pattern such as `/api/books/:id`, `static` or `unmatched` |
| `http_request_duration_seconds` | `method`, `route` | Request duration histogram, buckets from 5 ms to 30 s |
| `dailypage_uploads_total` | `outcome` | PDF uploads that were `added`, `rejected` with a 4xx, or `failed` with a 5xx |
| `dailypage_unhandled_errors_total` | | Errors that reached the error handler as a 500 |
| `process_*`, `nodejs_*` | | CPU, memory, event loop lag and GC from the Prometheus client's default collectors |

Health probes and scrapes of `/healthz` and `/metrics` stay out of the request log.

### Error tracking

With `SENTRY_DSN` set, `src/errorReporter.js` loads `@sentry/node` and reports each error the server answers with a 500, and a damaged `books.json`, tagged `request_id` with the same id as the response body and the log line.
A crash is reported too, and the process waits up to 2 seconds for the report before it exits 1.
Stopping the server with SIGTERM or SIGINT also waits up to 2 seconds for reports still queued.
Client errors, such as a bad request or an unreadable PDF, are not reported.
The SDK runs with its default integrations off, no tracing, and no headers, cookies, query strings, bodies or user data, so an event carries the error, its stack, the route and the request id.
Without `SENTRY_DSN` the SDK is never loaded and the server makes no network calls.

### Security headers

helmet sets the usual hardening headers on every response, including errors.
The Content-Security-Policy allows scripts only from the server itself, styles from the server, inline style attributes and Google Fonts, and fonts from Google Fonts.
HSTS and `upgrade-insecure-requests` stay off, because the server usually runs over plain HTTP on a laptop or LAN, and they would send a LAN browser to an HTTPS port nothing listens on.
Put the server behind a TLS proxy before exposing it to the internet.

## Architecture

```
server.js              reads config, builds the logger and store, starts listening
src/
  app.js               createApp(): routes, upload handling, /healthz, JSON error handler
  lifecycle.js         listen() with a clear message for a taken port, graceful shutdown on SIGTERM
  config.js            zod schema for environment variables
  validation.js        zod schemas for request bodies, PDF signature check
  logger.js            pino logger
  metrics.js           Prometheus registry, request and upload counters
  errorReporter.js     optional Sentry reporting of 500s and crashes
  types.d.ts           Book, Action, BookStore and other shapes the JSDoc refers to
  pdf.js               PDF text and metadata through pdfjs-dist
  extract.js           action sentence scoring and title guessing
  books.js             book creation, tried toggling, today's pick, stats
  bookStore.js         JSON file store with atomic writes
public/                web client, plain HTML, CSS and JavaScript
test/                  Vitest suites, helpers build temp apps and in-memory PDFs
e2e/                   Playwright suites for the web client and the Capacitor app's web code
public-mobile/         web code of the Capacitor app
capacitor-app/         Capacitor shell and Gradle project for public-mobile/
kotlin-app/            native Kotlin app
```

`createApp` takes its store, upload folder, PDF parser, clock, logger and metrics as arguments.
Production wires the real ones in `server.js`, and tests pass temporary folders and fakes.

`extract.js` scores each sentence up for action verbs, advice phrases, time markers and a readable length, and down for questions, anecdotes and figure references.
It keeps the five highest scorers that are not near-duplicates of each other.
`docs/EXTRACTION.md` explains the heuristic and where it fails.

## Android apps

### Capacitor app

`public-mobile/` is the web code for the Capacitor app.
`capacitor-app/` is its native shell, with its own `package.json` and lockfile for the `@capacitor/*` packages, `capacitor.config.json`, and the Gradle project in `capacitor-app/android/`.
The root `package.json` holds only the web server and the tooling, so `npm ci` at the root never installs Capacitor.
It reads PDFs on the device with a vendored copy of pdf.js, splits them into passages, and stores Gemini embeddings in IndexedDB.
Each morning it can take a short voice note about your day, retrieve matching passages per book, and ask Gemini for that day's actions.
`docs/ARCHITECTURE.md` describes the retrieval pipeline, carry-over and stats for both Android apps.

```bash
cd capacitor-app
npm ci
npm run build   # cap sync android, then ./gradlew assembleDebug
# APK at capacitor-app/android/app/build/outputs/apk/debug/app-debug.apk
```

Onboarding offers one prebuilt starter book, Sun Tzu's The Art of War in the public-domain Lionel Giles translation.
Its passages and embeddings ship in `public-mobile/assets/seeds/`, so it installs without an API key.
`scripts/build-seeds.mjs` rebuilds seed files from PDFs listed in `scripts/seeds.config.json`.
It needs `GEMINI_API_KEY` and the source PDFs, which are not in the repo.

### Kotlin app

`kotlin-app/` is a native rewrite with Jetpack Compose, Room, a home-screen widget and a morning notification.
It ships the same seed files under `kotlin-app/app/src/main/assets/`.
Open the folder in Android Studio, or build from the command line.

```bash
cd kotlin-app
./gradlew assembleDebug
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).
Security reports and the server's safeguards are in [SECURITY.md](SECURITY.md).
