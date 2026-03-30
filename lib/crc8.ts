/**
 * CRC-8 checksum using the standard polynomial 0x07 (x^8 + x^2 + x + 1).
 * This matches the Teensy firmware's CRC implementation.
 */

const CRC8_POLYNOMIAL = 0x07;

/** Pre-computed CRC8 lookup table for O(1) per-byte computation. */
const crc8LookupTable: Uint8Array = buildCrc8Table();

function buildCrc8Table(): Uint8Array {
  const table = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    let crc = i;
    for (let bit = 0; bit < 8; bit++) {
      if (crc & 0x80) {
        crc = ((crc << 1) ^ CRC8_POLYNOMIAL) & 0xff;
      } else {
        crc = (crc << 1) & 0xff;
      }
    }
    table[i] = crc;
  }
  return table;
}

/**
 * Calculate CRC-8 over the given bytes.
 * @param data - The data to checksum.
 * @returns A single byte (0-255) CRC value.
 */
export function calculateCrc8(data: Uint8Array): number {
  let crc = 0x00;
  for (let i = 0; i < data.length; i++) {
    crc = crc8LookupTable[crc ^ data[i]];
  }
  return crc;
}

/**
 * Verify that the last byte of a payload matches the CRC-8 of the preceding bytes.
 * @returns true if the CRC matches, false otherwise.
 */
export function verifyCrc8(payloadWithCrc: Uint8Array): boolean {
  if (payloadWithCrc.length < 2) return false;

  const payloadBody = payloadWithCrc.slice(0, payloadWithCrc.length - 1);
  const receivedCrc = payloadWithCrc[payloadWithCrc.length - 1];
  const computedCrc = calculateCrc8(payloadBody);

  return computedCrc === receivedCrc;
}
