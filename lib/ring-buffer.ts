/**
 * A fixed-capacity ring buffer backed by a Uint8Array.
 * Designed for high-throughput serial data ingestion where we
 * append incoming chunks and consume delimited frames.
 */
export class RingBuffer {
  private buffer: Uint8Array;
  private head = 0; // next write position
  private tail = 0; // next read position
  private count = 0; // number of bytes currently stored

  constructor(private readonly capacity: number) {
    this.buffer = new Uint8Array(capacity);
  }

  /** Number of bytes currently in the buffer. */
  get length(): number {
    return this.count;
  }

  /** Append a chunk of bytes. Silently drops oldest data on overflow. */
  append(data: Uint8Array): void {
    for (let i = 0; i < data.length; i++) {
      this.buffer[this.head] = data[i];
      this.head = (this.head + 1) % this.capacity;
      if (this.count === this.capacity) {
        // Overwrite oldest — advance tail
        this.tail = (this.tail + 1) % this.capacity;
      } else {
        this.count++;
      }
    }
  }

  /** Peek at the byte at the given offset from tail (0 = oldest). */
  peekAt(offset: number): number {
    if (offset >= this.count) throw new RangeError("offset out of bounds");
    return this.buffer[(this.tail + offset) % this.capacity];
  }

  /**
   * Search for a delimiter byte and extract all bytes up to (but not including) it.
   * The delimiter byte is consumed but not included in the returned array.
   * Returns null if the delimiter is not found.
   */
  extractFrameUntil(delimiter: number): Uint8Array | null {
    // Find delimiter
    let delimiterOffset = -1;
    for (let i = 0; i < this.count; i++) {
      if (this.buffer[(this.tail + i) % this.capacity] === delimiter) {
        delimiterOffset = i;
        break;
      }
    }

    if (delimiterOffset === -1) return null;

    // Extract bytes before delimiter
    const frame = new Uint8Array(delimiterOffset);
    for (let i = 0; i < delimiterOffset; i++) {
      frame[i] = this.buffer[(this.tail + i) % this.capacity];
    }

    // Advance past frame bytes + delimiter
    const bytesToConsume = delimiterOffset + 1;
    this.tail = (this.tail + bytesToConsume) % this.capacity;
    this.count -= bytesToConsume;

    return frame;
  }

  /** Discard all data. */
  clear(): void {
    this.head = 0;
    this.tail = 0;
    this.count = 0;
  }
}
