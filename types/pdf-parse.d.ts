// pdf-parse ships no types. src/pdf.js imports this file of the package
// directly, so declare just the call it makes.
declare module 'pdf-parse/lib/pdf-parse.js' {
  import type { ParsedPdf } from '../src/types.js';
  export default function pdfParse(data: Uint8Array): Promise<ParsedPdf>;
}
