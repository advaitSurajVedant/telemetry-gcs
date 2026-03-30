/**
 * Consistent Overhead Byte Stuffing (COBS) encoder and decoder.
 *
 * COBS replaces every 0x00 byte in a payload so that 0x00 can be
 * used as an unambiguous frame delimiter on the wire.
 *
 * Reference: Cheshire & Baker, 1999 — IEEE/ACM Transactions on Networking.
 */

/**
 * COBS-encode a payload.
 * Returns a new Uint8Array that contains NO zero bytes.
 */
export function cobsEncode(payload: Uint8Array): Uint8Array {
  const maxEncodedLength = payload.length + Math.ceil(payload.length / 254) + 1;
  const encodedBuffer = new Uint8Array(maxEncodedLength);

  let readIndex = 0;
  let writeIndex = 1; // first byte will be the overhead code
  let codeIndex = 0; // position where the next overhead code will be written
  let distanceToNextZero = 1;

  while (readIndex < payload.length) {
    if (payload[readIndex] === 0x00) {
      encodedBuffer[codeIndex] = distanceToNextZero;
      codeIndex = writeIndex++;
      distanceToNextZero = 1;
    } else {
      encodedBuffer[writeIndex++] = payload[readIndex];
      distanceToNextZero++;
      if (distanceToNextZero === 0xff) {
        // Max block length reached — emit code and start a new block
        encodedBuffer[codeIndex] = distanceToNextZero;
        codeIndex = writeIndex++;
        distanceToNextZero = 1;
      }
    }
    readIndex++;
  }

  encodedBuffer[codeIndex] = distanceToNextZero;
  return encodedBuffer.slice(0, writeIndex);
}

/**
 * COBS-decode a frame (the 0x00 delimiter must already be stripped).
 * Returns the original payload as a new Uint8Array, or null if the
 * frame is malformed.
 */
export function cobsDecode(encodedFrame: Uint8Array): Uint8Array | null {
  if (encodedFrame.length === 0) return null;

  const decodedBuffer = new Uint8Array(encodedFrame.length);
  let readIndex = 0;
  let writeIndex = 0;

  while (readIndex < encodedFrame.length) {
    const code = encodedFrame[readIndex];
    if (code === 0x00) return null; // unexpected zero inside frame

    readIndex++;
    const dataByteCount = code - 1;

    if (readIndex + dataByteCount > encodedFrame.length) return null; // truncated

    for (let i = 0; i < dataByteCount; i++) {
      if (encodedFrame[readIndex] === 0x00) return null; // unexpected zero
      decodedBuffer[writeIndex++] = encodedFrame[readIndex++];
    }

    // If code < 0xFF, the original data had a 0x00 here (unless we're at the end)
    if (code < 0xff && readIndex < encodedFrame.length) {
      decodedBuffer[writeIndex++] = 0x00;
    }
  }

  return decodedBuffer.slice(0, writeIndex);
}
