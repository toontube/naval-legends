// Minimal, dependency-free reader for Drach's .xlsx and .docx files (both are zip + XML). Dev-time only, never bundled.
// Reads: first worksheet cells with italic flags, and docx tables as rows of plain text.
import fs from 'node:fs';
import zlib from 'node:zlib';

export function unzip(file: string): Map<string, Buffer> {
  const b = fs.readFileSync(file);
  let eocd = b.length - 22;
  while (eocd >= 0 && b.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error(`${file} is not a zip (xlsx/docx) file`);
  const out = new Map<string, Buffer>();
  let p = b.readUInt32LE(eocd + 16);
  for (let i = 0, n = b.readUInt16LE(eocd + 10); i < n; i++) {
    const method = b.readUInt16LE(p + 10), size = b.readUInt32LE(p + 20), nameLen = b.readUInt16LE(p + 28);
    const extraLen = b.readUInt16LE(p + 30), commentLen = b.readUInt16LE(p + 32), local = b.readUInt32LE(p + 42);
    const name = b.toString('utf8', p + 46, p + 46 + nameLen);
    const start = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
    const raw = b.subarray(start, start + size);
    out.set(name, method === 0 ? raw : zlib.inflateRawSync(raw));
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

const decode = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const texts = (xml: string, tag: string) => [...xml.matchAll(new RegExp(`<${tag}(?: [^>]*)?>([^<]*)</${tag}>`, 'g'))].map((m) => decode(m[1])).join('');
const italicTag = /<i(?: val="(?:1|true)")?\s*\/>/;

export type Cell = { v: string; italic: boolean };
const colIndex = (ref: string) => [...ref.replace(/\d+/g, '')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

// First worksheet -> rows of cells. A cell is italic when its style font is italic or all of its rich-text runs are.
export function readSheet(file: string): Cell[][] {
  const z = unzip(file);
  const str = (name: string) => z.get(name)?.toString('utf8') ?? '';
  const shared = [...str('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(([, si]) => {
    const runs = [...si.matchAll(/<r>([\s\S]*?)<\/r>/g)].map((m) => m[1]);
    return { v: texts(si, 't'), italic: runs.length > 0 && runs.every((r) => italicTag.test(r.match(/<rPr>[\s\S]*?<\/rPr>/)?.[0] ?? '')) };
  });
  const styles = str('xl/styles.xml');
  const fonts = [...(styles.match(/<fonts[^>]*>([\s\S]*?)<\/fonts>/)?.[1] ?? '').matchAll(/<font>([\s\S]*?)<\/font>|<font\/>/g)].map((m) => italicTag.test(m[1] ?? ''));
  const xfs = [...(styles.match(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/)?.[1] ?? '').matchAll(/<xf [^>]*?fontId="(\d+)"/g)].map((m) => fonts[+m[1]] ?? false);
  const sheet = str('xl/worksheets/sheet1.xml');
  if (!sheet) throw new Error(`${file} has no first worksheet`);
  return [...sheet.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map(([, row]) => {
    const cells: Cell[] = [];
    for (const [, attrs, body] of row.matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attrs.match(/r="([A-Z]+\d+)"/)?.[1] ?? '';
      const type = attrs.match(/t="(\w+)"/)?.[1];
      const styleItalic = xfs[+(attrs.match(/s="(\d+)"/)?.[1] ?? 0)] ?? false;
      const raw = body ? texts(body, 'v') : '';
      const cell = type === 's' ? shared[+raw] : { v: type === 'inlineStr' ? texts(body ?? '', 't') : raw, italic: false };
      cells[colIndex(ref)] = { v: cell?.v ?? '', italic: styleItalic || !!cell?.italic };
    }
    return Array.from(cells, (c) => c ?? { v: '', italic: false });
  });
}

// Every table in a .docx -> rows of cell text.
export function readDocxTables(file: string): string[][][] {
  const doc = unzip(file).get('word/document.xml')?.toString('utf8');
  if (!doc) throw new Error(`${file} is not a .docx`);
  return [...doc.matchAll(/<w:tbl>([\s\S]*?)<\/w:tbl>/g)].map(([, tbl]) =>
    [...tbl.matchAll(/<w:tr[ >]([\s\S]*?)<\/w:tr>/g)].map(([, tr]) =>
      [...tr.matchAll(/<w:tc>([\s\S]*?)<\/w:tc>/g)].map(([, tc]) => texts(tc, 'w:t').trim())));
}
