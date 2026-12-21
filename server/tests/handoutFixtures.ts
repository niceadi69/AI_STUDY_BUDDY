import { crc32 } from 'node:zlib';

export const handoutLines = [
  'Photosynthesis converts light energy into chemical energy.',
  'Chlorophyll absorbs mainly red and blue light in chloroplasts.',
  'The light reactions take place in the thylakoid membranes.',
  'Water is split during the light reactions and oxygen is released.',
  'ATP and NADPH carry energy and electrons to the Calvin cycle.',
  'The Calvin cycle takes place in the chloroplast stroma.',
  'Carbon dioxide is fixed when the enzyme Rubisco binds it to RuBP.',
  'The Calvin cycle uses ATP and NADPH to produce G3P.',
  'Some G3P is used to regenerate RuBP so the cycle can continue.',
  'Stomata are pores that allow carbon dioxide to enter leaves.',
];
export const handoutText = handoutLines.join('\n');

function pdf(lines = handoutLines): Buffer {
  const stream = 'BT /F1 11 Tf 40 760 Td ' +
    lines.map((line) => '(' + line.replace(/[\\()]/g, '\\$&') + ') Tj 0 -16 Td').join('\n') + ' ET';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + Buffer.byteLength(stream) + ' >>\nstream\n' + stream + '\nendstream',
  ];
  let out = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object, i) => { offsets.push(Buffer.byteLength(out)); out += (i + 1) + ' 0 obj\n' + object + '\nendobj\n'; });
  const xref = Buffer.byteLength(out);
  out += 'xref\n0 6\n0000000000 65535 f \n' +
    offsets.slice(1).map((offset) => String(offset).padStart(10, '0') + ' 00000 n \n').join('') +
    'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
  return Buffer.from(out);
}

function docx(lines = handoutLines, rows: string[][] = []): Buffer {
  const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const paragraph = (line: string) => '<w:p><w:r><w:t>' + xml(line) + '</w:t></w:r></w:p>';
  const table = rows.length ? '<w:tbl>' + rows.map((row) => '<w:tr>' +
    row.map((cell) => '<w:tc>' + paragraph(cell) + '</w:tc>').join('') + '</w:tr>').join('') + '</w:tbl>' : '';
  const files: [string, string][] = [
    ['[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ['word/document.xml', '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
      lines.map(paragraph).join('') + table + '</w:body></w:document>'],
  ];
  const local: Buffer[] = [], central: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of files) {
    const filename = Buffer.from(name), data = Buffer.from(content), crc = crc32(data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50); header.writeUInt16LE(20, 4);
    header.writeUInt32LE(crc, 14); header.writeUInt32LE(data.length, 18); header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(filename.length, 26);
    const directory = Buffer.alloc(46);
    directory.writeUInt32LE(0x02014b50); directory.writeUInt16LE(20, 4); directory.writeUInt16LE(20, 6);
    directory.writeUInt32LE(crc, 16); directory.writeUInt32LE(data.length, 20); directory.writeUInt32LE(data.length, 24);
    directory.writeUInt16LE(filename.length, 28); directory.writeUInt32LE(offset, 42);
    local.push(header, filename, data); central.push(directory, filename);
    offset += header.length + filename.length + data.length;
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}
export function handoutFixture(format: 'pdf' | 'docx' | 'txt'): Buffer {
  return format === 'pdf' ? pdf() : format === 'docx' ? docx() : Buffer.from(handoutText);
}

export function structuredHandoutFixture(format: 'pdf' | 'docx' | 'txt'): Buffer {
  const lines = ['Plant Biology', '- Chlorophyll absorbs mainly red and blue light in chloroplasts.',
    'Photosyn-', 'thesis converts light energy into chemical energy.',
    '- The Calvin cycle takes place in the chloroplast stroma.'];
  const rows = [['Process', 'Location'], ['Light reactions', 'Thylakoid membranes'], ['Calvin cycle', 'Stroma']];
  if (format === 'docx') return docx(lines, rows);
  const text = [...lines, ...rows.map((row) => row.join(' | '))];
  return format === 'pdf' ? pdf(text) : Buffer.from(text.join('\n'));
}
