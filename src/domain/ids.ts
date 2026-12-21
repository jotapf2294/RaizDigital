const HEX_BYTE = Array.from({ length: 256 }, (_, index) => index.toString(16).padStart(2, '0'));

export function uuidv7(): string {
  if (!globalThis.crypto?.getRandomValues) {
    throw new Error('Este ambiente não disponibiliza geração segura de IDs.');
  }

  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);

  let timestamp = Date.now();
  for (let index = 5; index >= 0; index -= 1) {
    bytes[index] = timestamp % 256;
    timestamp = Math.floor(timestamp / 256);
  }

  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, byte => HEX_BYTE[byte]).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
