import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { makeTestApp } from './helpers/tmpApp.js';

let ctx;
afterEach(() => ctx?.cleanup());

function directives(header) {
  return Object.fromEntries(
    header.split(';').map((d) => {
      const [name, ...values] = d.trim().split(/\s+/);
      return [name, values];
    }),
  );
}

describe('security headers', () => {
  it('sends a CSP that allows only our scripts and Google Fonts', async () => {
    ctx = makeTestApp();
    const res = await request(ctx.app).get('/api/books');
    const csp = directives(res.headers['content-security-policy']);
    expect(csp['script-src']).toEqual(["'self'"]);
    expect(csp['script-src-attr']).toEqual(["'none'"]);
    expect(csp['object-src']).toEqual(["'none'"]);
    expect(csp['frame-ancestors']).toEqual(["'none'"]);
    expect(csp['style-src']).toEqual(["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com']);
    expect(csp['font-src']).toEqual(["'self'", 'https://fonts.gstatic.com']);
    expect(csp['connect-src']).toEqual(["'self'"]);
  });

  it('does not push plain-HTTP LAN visitors to HTTPS', async () => {
    ctx = makeTestApp();
    const res = await request(ctx.app).get('/api/books');
    expect(res.headers['content-security-policy']).not.toContain('upgrade-insecure-requests');
    expect(res.headers['strict-transport-security']).toBeUndefined();
  });

  it('sets the usual hardening headers on every response, errors included', async () => {
    ctx = makeTestApp();
    for (const path of ['/api/books', '/api/nothing-here', '/healthz']) {
      const res = await request(ctx.app).get(path);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-frame-options']).toBe('SAMEORIGIN');
      expect(res.headers['referrer-policy']).toBe('no-referrer');
      expect(res.headers['cross-origin-opener-policy']).toBe('same-origin');
      expect(res.headers['x-powered-by']).toBeUndefined();
    }
  });
});
