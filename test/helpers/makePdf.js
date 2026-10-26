// Builds a minimal, valid PDF in memory so tests never need a real book.
// One page per entry in `pages`, each a list of text lines in Helvetica.
// A line given as an array of words draws each word on its own and moves the
// pen between them with no space character, the way Word exports and many
// other PDF writers lay out justified text.

function escapePdfString(s) {
  return s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

export function makePdf(pages, { title } = {}) {
  const pageList = Array.isArray(pages[0]) ? pages : [pages];
  const objects = [];
  const add = (body) => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = add(null);
  const pagesId = add(null);
  const fontId = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');

  const pageIds = pageList.map((lines) => {
    const ops = ['BT', '/F1 11 Tf', '14 TL', '72 720 Td'];
    for (const line of lines) {
      if (Array.isArray(line)) {
        // Step past each word with Td, then step back to the line start so T*
        // lands under it. Helvetica at 11pt is under 7pt per character.
        let x = 0;
        for (const word of line) {
          const step = word.length * 7 + 4;
          ops.push(`(${escapePdfString(word)}) Tj ${step} 0 Td`);
          x += step;
        }
        ops.push(`${-x} 0 Td T*`);
      } else {
        ops.push(`(${escapePdfString(line)}) Tj T*`);
      }
    }
    ops.push('ET');
    const stream = ops.join('\n');
    const contentId = add(
      `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`,
    );
    return add(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] ` +
        `/Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`,
    );
  });

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] =
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
  const infoId = title ? add(`<< /Title (${escapePdfString(title)}) >>`) : null;

  let out = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefAt = Buffer.byteLength(out);
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R`;
  if (infoId) out += ` /Info ${infoId} 0 R`;
  out += ` >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
