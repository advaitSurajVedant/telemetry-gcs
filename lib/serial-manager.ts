/**
 * Web Serial manager — handles connecting, reading, deframing,
 * COBS decoding, CRC verification, schema parsing, and dispatching
 * parsed data into the Zustand stores.
 *
 * This runs entirely in the browser's main thread using the
 * Web Serial API's built-in streaming.
 */

"use client";

import { cobsDecode, cobsEncode } from "./cobs";
import { calculateCrc8, verifyCrc8 } from "./crc8";
import { parsePayload } from "./schema-parser";
import { RingBuffer } from "./ring-buffer";
import { quaternionToEuler } from "./quaternion";
import { Protocol } from "./teensy-protocol";
import {
  useSerialStore,
  useSchemaStore,
  useTelemetryStore,
  type TerminalLogEntry,
} from "./stores";

const FRAME_DELIMITER = 0x00;
const RING_BUFFER_CAPACITY = 16384; // 16 KB

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join(" ");
}

let readLoopAbortController: AbortController | null = null;
let activeReader: ReadableStreamDefaultReader<Uint8Array> | null = null;

// ---------------------------------------------------------------------------
// Pending buffers — accumulate data here, flush to stores on a timer
// ---------------------------------------------------------------------------
let pendingTerminalEntries: import("./stores").TerminalLogEntry[] = [];
let pendingTelemetryPushes: { commandId: number; fields: { key: string; value: number }[]; timestamp: number }[] = [];
let pendingPacketsReceived = 0;
let pendingPacketsCrcFailed = 0;
let flushTimer: ReturnType<typeof setInterval> | null = null;

function startFlushLoop(): void {
  if (flushTimer) return;
  flushTimer = setInterval(flushPendingData, 100); // 10 updates/sec max
}

function stopFlushLoop(): void {
  if (flushTimer) {
    clearInterval(flushTimer);
    flushTimer = null;
  }
  // Final flush
  flushPendingData();
}

function flushPendingData(): void {
  // Flush terminal entries
  if (pendingTerminalEntries.length > 0) {
    const entries = pendingTerminalEntries;
    pendingTerminalEntries = [];
    useSerialStore.getState().addTerminalEntries(entries);
  }

  // Flush packet stats (single set() call)
  if (pendingPacketsReceived > 0 || pendingPacketsCrcFailed > 0) {
    const rx = pendingPacketsReceived;
    const crc = pendingPacketsCrcFailed;
    pendingPacketsReceived = 0;
    pendingPacketsCrcFailed = 0;
    useSerialStore.getState().addPacketStats(rx, crc);
  }

  // Flush telemetry data (single set() call)
  if (pendingTelemetryPushes.length > 0) {
    const items = pendingTelemetryPushes;
    pendingTelemetryPushes = [];
    useTelemetryStore.getState().pushDataBatch(items);
  }
}

/**
 * Request a serial port from the user and open it.
 */
export async function connectSerial(): Promise<void> {
  const store = useSerialStore.getState();

  if (!("serial" in navigator)) {
    store.setError("Web Serial API not supported in this browser.");
    store.setStatus("error");
    return;
  }

  try {
    store.setStatus("connecting");
    const port = await navigator.serial.requestPort();
    await port.open({ baudRate: store.baudRate });
    store.setPort(port);
    store.setStatus("connected");
    store.setError(null);

    store.addTerminalEntry({
      timestamp: performance.now(),
      direction: "info",
      rawHex: "",
      decoded: `Connected at ${store.baudRate} baud`,
    });

    startFlushLoop();
    startReadLoop(port);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    store.setError(message);
    store.setStatus("error");
  }
}

/**
 * Disconnect the current serial port.
 */
export async function disconnectSerial(): Promise<void> {
  const store = useSerialStore.getState();

  // Signal the read loop to stop
  readLoopAbortController?.abort();
  readLoopAbortController = null;

  // Stop the flush loop and flush remaining data
  stopFlushLoop();

  // Release the reader lock
  if (activeReader) {
    try {
      await activeReader.cancel();
    } catch {
      // reader may already be released
    }
    activeReader = null;
  }

  const port = store.port;
  if (port) {
    try {
      await port.close();
    } catch {
      // port may already be closed
    }
    store.setPort(null);
  }

  store.setStatus("disconnected");
  store.addTerminalEntry({
    timestamp: performance.now(),
    direction: "info",
    rawHex: "",
    decoded: "Disconnected",
  });
}

/**
 * Send a command to the Teensy.
 * The command is COBS-encoded with a CRC8 appended, then framed with 0x00.
 */
export async function sendCommand(
  commandId: number,
  commandValue: number
): Promise<void> {
  const store = useSerialStore.getState();
  const port = store.port;
  if (!port?.writable) return;

  const payload = new Uint8Array([commandId, commandValue]);
  const crc = calculateCrc8(payload);
  const payloadWithCrc = new Uint8Array([...payload, crc]);
  const encoded = cobsEncode(payloadWithCrc);

  // Frame: [COBS-encoded data] [0x00 delimiter]
  const frame = new Uint8Array(encoded.length + 1);
  frame.set(encoded);
  frame[encoded.length] = FRAME_DELIMITER;

  const writer = port.writable.getWriter();
  try {
    await writer.write(frame);
    store.addTerminalEntry({
      timestamp: performance.now(),
      direction: "tx",
      rawHex: bytesToHex(frame),
      decoded: `CMD 0x${commandId.toString(16).padStart(2, "0")} VAL 0x${commandValue.toString(16).padStart(2, "0")}`,
    });
  } finally {
    writer.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// Internal read loop
// ---------------------------------------------------------------------------

function startReadLoop(port: SerialPort): void {
  readLoopAbortController = new AbortController();
  const signal = readLoopAbortController.signal;
  const ringBuffer = new RingBuffer(RING_BUFFER_CAPACITY);

  const run = async () => {
    const readable = port.readable;
    if (!readable) return;

    try {
      activeReader = readable.getReader();
      const reader = activeReader;

      while (!signal.aborted) {
        const { value: chunk, done } = await reader.read();
        if (done || signal.aborted) break;

        if (chunk && chunk.length > 0) {
          ringBuffer.append(chunk);
          drainFrames(ringBuffer);
        }
      }

      reader.releaseLock();
    } catch (err: unknown) {
      if (!signal.aborted) {
        const message = err instanceof Error ? err.message : String(err);
        const store = useSerialStore.getState();
        store.setError(message);
        store.setStatus("error");
        store.addTerminalEntry({
          timestamp: performance.now(),
          direction: "error",
          rawHex: "",
          decoded: `Read error: ${message}`,
        });
      }
    }

    activeReader = null;
  };

  // Fire and forget — errors handled internally
  run();
}

/**
 * Extract and process all complete frames from the ring buffer.
 */
function drainFrames(ringBuffer: RingBuffer): void {
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const frame = ringBuffer.extractFrameUntil(FRAME_DELIMITER);
    if (!frame) break;
    if (frame.length === 0) continue; // empty frame (back-to-back delimiters)

    processFrame(frame);
  }
}

/**
 * Process a single COBS-encoded frame.
 * Writes to pending buffers — NOT directly to Zustand stores.
 */
function processFrame(encodedFrame: Uint8Array): void {
  pendingPacketsReceived++;

  const rawHex = bytesToHex(encodedFrame);

  // COBS decode
  const decoded = cobsDecode(encodedFrame);
  if (!decoded || decoded.length < 2) {
    pendingTerminalEntries.push({
      timestamp: performance.now(),
      direction: "error",
      rawHex,
      decoded: "COBS decode failed",
    });
    return;
  }

  // CRC verify
  if (!verifyCrc8(decoded)) {
    pendingPacketsCrcFailed++;
    pendingTerminalEntries.push({
      timestamp: performance.now(),
      direction: "error",
      rawHex,
      decoded: `CRC8 mismatch (got 0x${decoded[decoded.length - 1].toString(16).padStart(2, "0")})`,
    });
    return;
  }

  // Extract command ID and payload body (between Command ID and CRC)
  const commandId = decoded[0];
  const payloadBody = decoded.slice(1, decoded.length - 1);
  const decodedHex = bytesToHex(decoded);

  // Terminal log
  pendingTerminalEntries.push({
    timestamp: performance.now(),
    direction: "rx",
    rawHex,
    decoded: decodedHex,
  });

  // Look up schema for this command ID
  const schemaStore = useSchemaStore.getState();
  const schema = schemaStore.schemas.find((s) => s.commandId === commandId);
  if (!schema) return; // No schema defined — silently ignore

  const parsedFields = parsePayload(payloadBody, schema.fields);
  if (!parsedFields) return; // Payload too short for schema

  const timestamp = performance.now() / 1000;

  // Collect all fields (including derived) into one batch item
  const allFields = [...parsedFields];

  // --- Derived data for MSG_IMU ---
  if (commandId === Protocol.MSG_IMU) {
    const fieldMap = new Map(parsedFields.map((f) => [f.key, f.value]));
    const qw = fieldMap.get("quat_w");
    const qx = fieldMap.get("quat_x");
    const qy = fieldMap.get("quat_y");
    const qz = fieldMap.get("quat_z");

    if (qw !== undefined && qx !== undefined && qy !== undefined && qz !== undefined) {
      const { roll, pitch, yaw } = quaternionToEuler(qw, qx, qy, qz);
      allFields.push(
        { key: "roll", value: roll },
        { key: "pitch", value: pitch },
        { key: "yaw", value: yaw },
      );
    }

    // Decode status byte into individual sensor health values (0-3 accuracy)
    const statusByte = fieldMap.get("status");
    if (statusByte !== undefined) {
      allFields.push(
        { key: "status_accel", value: statusByte & 0x03 },
        { key: "status_gyro", value: (statusByte >> 2) & 0x03 },
        { key: "status_mag", value: (statusByte >> 4) & 0x03 },
      );
    }
  }

  pendingTelemetryPushes.push({ commandId, fields: allFields, timestamp });
}
