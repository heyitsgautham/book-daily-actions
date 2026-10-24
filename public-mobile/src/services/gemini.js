// Gemini REST client — BYOK. User pastes key in Profile → Settings.
// Endpoints:
//   embed:    POST /v1beta/models/gemini-embedding-001:batchEmbedContents
//   generate: POST /v1beta/models/gemini-2.5-flash:generateContent

const DEFAULT_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const BASE_OVERRIDE_KEY = 'dailypage:gemini-base';
const BASE = () => localStorage.getItem(BASE_OVERRIDE_KEY) || DEFAULT_BASE;
const KEY_STORE = 'dailypage:gemini:v1';
const EMBED_MODEL = 'gemini-embedding-001';
const GEN_MODEL = 'gemini-2.5-flash';
const EMBED_DIM = 768;

export function getApiKey() {
  return localStorage.getItem(KEY_STORE) || '';
}
export function setApiKey(k) {
  if (k && k.trim()) localStorage.setItem(KEY_STORE, k.trim());
  else localStorage.removeItem(KEY_STORE);
}
export function hasApiKey() {
  return !!getApiKey();
}

function requireKey() {
  const k = getApiKey();
  if (!k) throw new Error('Gemini API key not set. Open Profile → Settings to add one.');
  return k;
}

async function postJson(path, body) {
  const key = requireKey();
  const res = await fetch(`${BASE()}${path}?key=${encodeURIComponent(key)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Gemini ${res.status}: ${txt.slice(0, 300)}`);
  }
  return res.json();
}

// Batch embed up to ~100 texts per call. Splits automatically if longer.
export async function embedBatch(texts, taskType = 'RETRIEVAL_DOCUMENT', onProgress) {
  const out = [];
  const BATCH = 50;
  for (let i = 0; i < texts.length; i += BATCH) {
    const slice = texts.slice(i, i + BATCH);
    const body = {
      requests: slice.map((t) => ({
        model: `models/${EMBED_MODEL}`,
        content: { parts: [{ text: t }] },
        taskType,
        outputDimensionality: EMBED_DIM,
      })),
    };
    const json = await postJson(`/models/${EMBED_MODEL}:batchEmbedContents`, body);
    for (const e of json.embeddings || []) out.push(new Float32Array(e.values || e));
    if (onProgress) onProgress({ done: out.length, total: texts.length });
  }
  return out;
}

export async function embedOne(text, taskType = 'RETRIEVAL_QUERY') {
  const [v] = await embedBatch([text], taskType);
  return v;
}

// Plain text generation (for HyDE passage).
// Gemini 2.5 Flash burns thinking tokens by default — disable to get
// the full budget into the visible response.
export async function generateText(prompt, opts = {}) {
  const body = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: opts.temperature ?? 0.4,
      maxOutputTokens: opts.maxTokens ?? 1024,
      thinkingConfig: { thinkingBudget: 0 },
    },
  };
  const json = await postJson(`/models/${GEN_MODEL}:generateContent`, body);
  const parts = json?.candidates?.[0]?.content?.parts || [];
  return parts
    .map((p) => p.text || '')
    .join('')
    .trim();
}

function tryParseJson(text) {
  try {
    return JSON.parse(text);
  } catch {}
  const m = text.match(/\{[\s\S]*\}/);
  if (m) {
    try {
      return JSON.parse(m[0]);
    } catch {}
  }
  return null;
}

// JSON generation with response schema enforcement.
export async function generateJson(prompt, schema, opts = {}) {
  const body = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: opts.temperature ?? 0.6,
      maxOutputTokens: opts.maxTokens ?? 2048,
      responseMimeType: 'application/json',
      responseSchema: schema,
      thinkingConfig: { thinkingBudget: 0 },
    },
  };
  const json = await postJson(`/models/${GEN_MODEL}:generateContent`, body);
  const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const parsed = tryParseJson(text);
  if (parsed) return parsed;
  throw new Error(`Bad JSON from Gemini: ${text.slice(0, 200)}`);
}
