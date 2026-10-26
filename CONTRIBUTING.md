# Contributing

Thanks for helping with DailyPage.
This file covers the web server and the JavaScript in `public-mobile/`, which is where CI runs.

## Set up

```bash
npm ci
cp .env.example .env   # optional, every setting has a default
npm start
```

## Before you open a pull request

Run the same checks CI runs.

```bash
npm run lint
npm run typecheck
npm run format:check
npm run test:coverage
npm audit --audit-level=moderate
```

CI runs them on Node 22 and 24 for every push to `main` and every pull request, and scans the history for secrets with gitleaks.
A red check blocks the merge.

## How changes should look

- Keep one change per commit, and land a behavior change together with the test that proves it.
- Write commit subjects as `type(scope): subject`, for example `fix(extract): keep headings out of action text`.
  Types are `feat`, `fix`, `refactor`, `test`, `docs`, `build`, `ci`, `style`, `perf` and `chore`.
- For a bug fix, add a failing test first, then make it pass.
- Route handlers get their dependencies from `createApp`, so a test can pass a temporary store, a fake parser or a fixed clock instead of touching real files.
- Validate new request input with a zod schema in `src/validation.js`.
- Log through `req.log` inside routes, never `console.log`.
- Keep files under 500 lines, and split a module before it grows past that.

## Dependencies

Both `package.json` files pin exact versions, and `.npmrc` sets `save-exact=true` so `npm install <pkg>` keeps it that way.
Commit the lockfile in the same commit as the manifest change.
Both Gradle projects lock their resolved dependencies in `app/gradle.lockfile`.
After changing `kotlin-app/gradle/libs.versions.toml` or `capacitor-app/android/app/build.gradle`, refresh the lock with the command in the comment at the top of that project's build file and commit it alongside.
Dependabot opens weekly pull requests for npm, Gradle, GitHub Actions and the Docker base image, grouping minor and patch updates.

## Tests

Put server tests in `test/` and tests for `public-mobile/src/` modules in `test/mobile/`.
Build PDFs with `test/helpers/makePdf.js` instead of committing PDF files.
Never commit text from copyrighted books, in tests, seeds or fixtures.

## Security

Read [SECURITY.md](SECURITY.md) for how to report a problem and what the server already guards against.

## Secrets

Never commit `.env`, API keys or tokens.
`.gitignore` already excludes `.env` and `.env.*` except `.env.example`.
If you add an environment variable, add it to `.env.example` and the README table in the same commit.

## Android apps

The Android projects in `capacitor-app/android/` and `kotlin-app/` build with Gradle and need the Android SDK and JDK 21.
CI runs ktlint, the Kotlin unit tests and their Kover coverage floor, and builds both debug APKs on every push.
Run `./gradlew :app:ktlintCheck :app:testDebugUnitTest :app:koverVerifyDebug` in `kotlin-app/` before you push Kotlin changes, and `npm run build` in `capacitor-app/` after you change the Capacitor shell or its plugins.
