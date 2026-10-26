# Security

## Reporting a problem

Please do not open a public issue for a security problem.
Report it privately to the maintainer through GitHub, with the steps to reproduce it and the commit you tested.
You should hear back within a week.

## What the web server does to stay safe

| Area | What the code does | Where |
|---|---|---|
| Request input | zod schemas check upload fields and the tried body, and a PDF must start with `%PDF-` in its first 1024 bytes | `src/validation.js` |
| Uploads | multer caps a PDF at 50 MB, and the server deletes the temporary file after every upload, whatever the outcome | `src/app.js` |
| Upload rate | each client may start `UPLOADS_PER_MINUTE` uploads a minute, 10 by default, and gets 429 past that before anything is written to disk | `src/app.js` |
| Malformed uploads | a garbled multipart body or a damaged PDF answers 400 or 422 instead of crashing the process | `src/app.js`, `src/pdf.js` |
| PDF parsing | the current pdf.js from `pdfjs-dist` runs with `isEvalSupported` off, so it never compiles PDF content into code | `src/pdf.js` |
| Browser | helmet sends a Content-Security-Policy that allows scripts only from the server, plus `nosniff`, `frame-ancestors 'none'` and `no-referrer` | `src/app.js` |
| Errors | a 500 returns a generic message and a request id, and the details go only to the log, plus Sentry when `SENTRY_DSN` is set, which receives no headers, cookies, bodies or user data | `src/app.js`, `src/errorReporter.js` |
| Container | the image runs as the unprivileged `node` user and ships only `server.js`, `src/` and `public/` | `Dockerfile` |

The server has no accounts and no authentication.
It is meant for one person on a laptop or a home network.
Put it behind a TLS proxy with authentication before exposing it to the internet.

## API keys

The server needs no API key.
The two Android apps call Gemini with a key the user pastes in.
The Capacitor app keeps it in the WebView's `localStorage`, and the Kotlin app keeps it in Jetpack DataStore, both private to the app on the phone.
`GEMINI_API_KEY` in `.env` is read only by `scripts/build-seeds.mjs`, and `.env` is gitignored.

## Checks in CI

| Check | What it catches |
|---|---|
| `npm audit --audit-level=moderate` | known advisories in the server's and the Capacitor app's npm dependencies |
| gitleaks | secrets anywhere in the git history |
| eslint-plugin-security | `eval`, `child_process`, unsafe regular expressions, timing-unsafe comparisons, hidden Unicode characters |
| Dependabot | weekly update pull requests for npm, Gradle, GitHub Actions and the Docker base image |

`npm audit` misses advisories on prerelease versions such as `multer@1.4.5-lts.2`, because semver ranges like `<2.0.0` skip prereleases.
When a dependency is on a prerelease, check its advisories on GitHub by hand.
