import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.js'],
    coverage: {
      provider: 'v8',
      include: [
        'src/**/*.js',
        'public/dates.js',
        'public/text.js',
        'public-mobile/src/state/**/*.js',
        'public-mobile/src/services/**/*.js',
      ],
      // These wrap device and browser APIs (pdf.js workers, Web Audio, speech
      // recognition, CSS theme switching) and are checked on a phone instead.
      exclude: [
        'public-mobile/src/services/pdf.js',
        'public-mobile/src/services/sfx.js',
        'public-mobile/src/services/voice.js',
        'public-mobile/src/services/theme.js',
      ],
      reporter: ['text', 'lcov'],
      thresholds: {
        // The web server.
        'src/**': { lines: 90, functions: 90, branches: 85, statements: 90 },
        // Plan state and services of the Capacitor app, plus the web client's helpers.
        'public/**': { lines: 90, functions: 90, branches: 85, statements: 90 },
        'public-mobile/src/**': { lines: 90, functions: 85, branches: 80, statements: 90 },
      },
    },
  },
});
