// Request schemas for the JSON API. Route handlers only ever see input that
// passed one of these, so they can trust types and lengths.

import { z } from 'zod';

export const MAX_TITLE_LENGTH = 300;
export const MAX_AUTHOR_LENGTH = 200;

// Multipart form fields arrive as strings. A blank field means "not given",
// so the server falls back to PDF metadata or the file name.
/** @param {number} max */
const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

export const uploadFieldsSchema = z.object({
  title: optionalText(MAX_TITLE_LENGTH),
  author: optionalText(MAX_AUTHOR_LENGTH),
});

// The web client always sends a boolean. A missing body means "mark tried".
export const triedBodySchema = z.object({ undo: z.boolean().default(false) }).prefault({});

// The PDF spec lets the %PDF- header sit anywhere in the first 1024 bytes.
/** @param {Buffer} buf */
export function looksLikePdf(buf) {
  return buf.subarray(0, 1024).includes('%PDF-');
}

/** @typedef {{ path: PropertyKey[], message: string }} Issue */

export class ValidationError extends Error {
  /**
   * @param {Issue[]} issues
   * @param {number} [status]
   */
  constructor(issues, status = 400) {
    super(
      issues
        .map((i) => (i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message))
        .join('; '),
    );
    this.name = 'ValidationError';
    this.status = status;
  }
}

/**
 * @template {z.ZodType} S
 * @param {S} schema
 * @param {unknown} value
 * @returns {z.output<S>}
 */
export function parseOrThrow(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) throw new ValidationError(result.error.issues);
  return result.data;
}
