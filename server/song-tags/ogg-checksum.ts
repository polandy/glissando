/** Ogg's CRC-32: not the reflected one of ZIP (`src/glissando-file/crc32.ts`), nothing inverted. */
const POLYNOMIAL = 0x04c11db7;
const TOP_BIT = 0x80000000;

const TABLE = Uint32Array.from({ length: 256 }, (_, index) => {
  let remainder = index << 24;
  for (let bit = 0; bit < 8; bit++) {
    remainder = (remainder & TOP_BIT) === 0 ? remainder << 1 : (remainder << 1) ^ POLYNOMIAL;
  }
  return remainder;
});

/** The checksum of a page whose own checksum field is zero. */
export function oggChecksum(page: Uint8Array): number {
  let crc = 0;
  for (const byte of page) crc = (crc << 8) ^ (TABLE[(crc >>> 24) ^ byte] ?? 0);
  return crc >>> 0;
}
