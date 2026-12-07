// Independent zip reader for tests (not the writer's own code): follows the end-of-central-directory record, then the
// central directory, then each local header. Only stored entries (method 0) are read.

/** Entries [{ name, flags, method, crc, size, bytes }] of a zip given as bytes. */
export function readZip(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocd = bytes.length - 22;
  if (view.getUint32(eocd, true) !== 0x06054b50) throw new Error('no end-of-central-directory record at the end');
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder();
  const entries = [];
  for (let i = 0; i < count; i += 1) {
    if (view.getUint32(p, true) !== 0x02014b50) throw new Error(`bad central header ${i}`);
    const flags = view.getUint16(p + 8, true);
    const method = view.getUint16(p + 10, true);
    const crc = view.getUint32(p + 16, true);
    const size = view.getUint32(p + 24, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    const name = decoder.decode(bytes.slice(p + 46, p + 46 + nameLen));
    if (view.getUint32(local, true) !== 0x04034b50) throw new Error(`bad local header of ${name}`);
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    entries.push({ name, flags, method, crc, size, bytes: bytes.slice(start, start + size) });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

/** Text of the named entry of a zip. */
export function zipText(input, name) {
  const entry = readZip(input).find((e) => e.name === name);
  if (!entry) throw new Error(`no entry ${name}`);
  return new TextDecoder('utf-8', { ignoreBOM: true }).decode(entry.bytes);
}

/** Bytes of a Blob (jsdom has no Blob.arrayBuffer). */
export const blobBytes = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(new Uint8Array(reader.result));
  reader.onerror = reject;
  reader.readAsArrayBuffer(blob);
});
