// Shapes shared by the server modules. The JavaScript files reference these
// from JSDoc, and `npm run typecheck` checks them with tsc.

export interface Action {
  id: string;
  text: string;
  position: number;
  tried: boolean;
  /** Local calendar days (YYYY-MM-DD) the action was marked tried. */
  triedDates: string[];
}

export interface Book {
  id: string;
  title: string;
  author: string;
  pages: number;
  /** ISO timestamp of the upload. */
  uploadedAt: string;
  actions: Action[];
}

export interface BookStore {
  file: string;
  load(): Book[];
  save(books: Book[]): void;
}

export interface ParsedPdf {
  text: string;
  numpages: number;
  info: { Title?: string; Author?: string } | null;
}

export interface TodayPick {
  book: Pick<Book, 'id' | 'title' | 'author'>;
  action: Action;
}

export interface Stats {
  books: number;
  total: number;
  tried: number;
  sessions: number;
  daysActive: number;
}

export type UploadOutcome = 'added' | 'rejected' | 'failed';

export interface Metrics {
  registry: import('@prometheus-io/client').Registry;
  middleware: import('express').RequestHandler;
  upload(outcome: UploadOutcome): void;
  unhandledError(): void;
}

export interface ErrorReporter {
  /** True when errors go to Sentry. */
  enabled: boolean;
  capture(err: unknown, context?: { requestId?: string; [key: string]: unknown }): void;
  flush(timeoutMs?: number): Promise<boolean>;
}
