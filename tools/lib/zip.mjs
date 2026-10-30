// Läser zip-arkiv (lagrade eller deflate-komprimerade poster) – för import av inspelningar.
import { inflateRawSync } from 'node:zlib';

export function readZip(buf) {
  // Centralkatalogens slutpost: sök bakifrån efter signaturen.
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('Ingen zip-fil (slutposten saknas)');
  const count = buf.readUInt16LE(end + 10);
  let p = buf.readUInt32LE(end + 16);
  const out = [];
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Trasig centralkatalog');
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extra = buf.readUInt16LE(p + 30);
    const comment = buf.readUInt16LE(p + 32);
    const offset = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8');
    const start = offset + 30 + buf.readUInt16LE(offset + 26) + buf.readUInt16LE(offset + 28);
    const raw = buf.subarray(start, start + size);
    if (!name.endsWith('/')) out.push({ name, data: method === 0 ? raw : method === 8 ? inflateRawSync(raw) : null, method });
    p += 46 + nameLen + extra + comment;
  }
  return out;
}
