import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  embedBatch,
  embedOne,
  generateJson,
  generateText,
  getApiKey,
  hasApiKey,
  setApiKey,
} from '../../public-mobile/src/services/gemini.js';
import { memoryStorage } from './memoryStorage.js';

const KEY = 'dailypage:gemini:v1';

function ok(body) {
  return { ok: true, status: 200, json: async () => body };
}

let fetch;
beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage({ [KEY]: 'test-key' }));
  fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
});
afterEach(() => vi.unstubAllGlobals());

const sentBody = (call = 0) => JSON.parse(fetch.mock.calls[call][1].body);
const sentUrl = (call = 0) => fetch.mock.calls[call][0];

describe('API key storage', () => {
  it('trims a pasted key and removes it when cleared', () => {
    setApiKey('  AIza-new  ');
    expect(getApiKey()).toBe('AIza-new');
    setApiKey('   ');
    expect(hasApiKey()).toBe(false);
  });

  it('refuses to call Gemini without a key', async () => {
    setApiKey('');
    await expect(generateText('hi')).rejects.toThrow(/API key not set/);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('embedBatch', () => {
  it('sends 768-dimension requests in batches of 50 and keeps order', async () => {
    fetch.mockImplementation(async (_url, init) => {
      const { requests } = JSON.parse(init.body);
      return ok({
        embeddings: requests.map((r) => ({ values: [r.content.parts[0].text.length] })),
      });
    });
    const texts = Array.from({ length: 120 }, (_, i) => 'x'.repeat(i + 1));
    const progress = vi.fn();
    const out = await embedBatch(texts, 'RETRIEVAL_DOCUMENT', progress);

    expect(fetch).toHaveBeenCalledTimes(3);
    expect(sentBody(0).requests).toHaveLength(50);
    expect(sentBody(2).requests).toHaveLength(20);
    expect(sentBody(0).requests[0]).toMatchObject({
      model: 'models/gemini-embedding-001',
      taskType: 'RETRIEVAL_DOCUMENT',
      outputDimensionality: 768,
    });
    expect(sentUrl()).toContain(':batchEmbedContents?key=test-key');
    expect(out.map((v) => v[0])).toEqual(texts.map((t) => t.length));
    expect(progress).toHaveBeenLastCalledWith({ done: 120, total: 120 });
  });

  it('embeds a single query with the query task type', async () => {
    fetch.mockResolvedValue(ok({ embeddings: [{ values: [0.25, 0.5] }] }));
    const v = await embedOne('what should I do today');
    expect(Array.from(v)).toEqual([0.25, 0.5]);
    expect(sentBody().requests[0].taskType).toBe('RETRIEVAL_QUERY');
  });

  it('surfaces the HTTP status and body of a failed call', async () => {
    fetch.mockResolvedValue({ ok: false, status: 429, text: async () => 'quota exceeded' });
    await expect(embedOne('x')).rejects.toThrow('Gemini 429: quota exceeded');
  });
});

describe('generateText', () => {
  it('joins the text parts and turns thinking off', async () => {
    fetch.mockResolvedValue(
      ok({ candidates: [{ content: { parts: [{ text: ' Walk ' }, { text: 'outside. ' }] } }] }),
    );
    expect(await generateText('prompt', { temperature: 0.1 })).toBe('Walk outside.');
    expect(sentBody().generationConfig).toMatchObject({
      temperature: 0.1,
      thinkingConfig: { thinkingBudget: 0 },
    });
  });

  it('returns an empty string when Gemini sends no candidates', async () => {
    fetch.mockResolvedValue(ok({}));
    expect(await generateText('prompt')).toBe('');
  });
});

describe('generateJson', () => {
  const reply = (text) => ok({ candidates: [{ content: { parts: [{ text }] } }] });

  it('parses a clean JSON reply and sends the schema', async () => {
    fetch.mockResolvedValue(reply('{"items":[]}'));
    expect(await generateJson('p', { type: 'object' })).toEqual({ items: [] });
    expect(sentBody().generationConfig).toMatchObject({
      responseMimeType: 'application/json',
      responseSchema: { type: 'object' },
    });
  });

  it('recovers JSON wrapped in prose or a code fence', async () => {
    fetch.mockResolvedValue(reply('Sure! ```json\n{"items":[{"action":"Go"}]}\n```'));
    expect(await generateJson('p', {})).toEqual({ items: [{ action: 'Go' }] });
  });

  it('throws with a preview when no JSON can be found', async () => {
    fetch.mockResolvedValue(reply('I cannot help with that.'));
    await expect(generateJson('p', {})).rejects.toThrow(
      'Bad JSON from Gemini: I cannot help with that.',
    );
  });
});
