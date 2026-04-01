/**
 * Web Serial manager — handles connecting, reading, deframing,
 * COBS decoding, CRC verification, schema parsing, and dispatching
 * parsed data into the Zustand stores.
 */

"use client";

import { cobsDecode, cobsEncode } from "./cobs";
import { calculateCrc8, verifyCrc8 } from "./crc8";
import { parsePayload, FIELD_TYPE_SIZE, writeField } from "./schema-parser";
import { RingBuffer } from "./ring-buffer";
import { quaternionToEuler } from "./quaternion";
import { Protocol } from "./teensy-protocol";
import {
  useSerialStore,
  useSchemaStore,
  useTelemetryStore,
  useComputedStore,
  type TerminalLogEntry,
  type FieldType,
  type BitFieldExtraction,
} from "./stores";

const FRAME_DELIMITER = 0x00;
const RING_BUFFER_CAPACITY = 16384;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join(" ");
}

let readLoopAbortController: AbortController | null = null;
let activeReader: ReadableStreamDefaultReader<Uint8Array> | null = null;

// ---------------------------------------------------------------------------
// Pending buffers
// ---------------------------------------------------------------------------
let pendingTerminalEntries: TerminalLogEntry[] = [];
let pendingTelemetryPushes: { commandId: number; fields: { key: string; value: number }[]; timestamp: number }[] = [];
let pendingPacketsReceived = 0;
let pendingPacketsCrcFailed = 0;
let flushTimer: ReturnType<typeof setInterval> | null = null;

function startFlushLoop(): void {
  if (flushTimer) return;
  flushTimer = setInterval(flushPendingData, 100);
}

function stopFlushLoop(): void {
  if (flushTimer) {
    clearInterval(flushTimer);
    flushTimer = null;
  }
  flushPendingData();
}

function flushPendingData(): void {
  if (pendingTerminalEntries.length > 0) {
    const entries = pendingTerminalEntries;
    pendingTerminalEntries = [];
    useSerialStore.getState().addTerminalEntries(entries);
  }

  if (pendingPacketsReceived > 0 || pendingPacketsCrcFailed > 0) {
    const rx = pendingPacketsReceived;
    const crc = pendingPacketsCrcFailed;
    pendingPacketsReceived = 0;
    pendingPacketsCrcFailed = 0;
    useSerialStore.getState().addPacketStats(rx, crc);
  }

  if (pendingTelemetryPushes.length > 0) {
    const items = pendingTelemetryPushes;
    pendingTelemetryPushes = [];
    useTelemetryStore.getState().pushDataBatch(items);
  }

  // Run computed variables on latest data
  runComputedVariables();
}

// ---------------------------------------------------------------------------
// Computed variable execution
// ---------------------------------------------------------------------------

// Cache compiled functions to avoid re-creating every flush
const compiledFunctions = new Map<string, ((...args: number[]) => number) | null>();

function runComputedVariables(): void {
  const computedVars = useComputedStore.getState().variables;
  if (computedVars.length === 0) return;

  const timestamp = performance.now() / 1000;
  const computedBatch: { commandId: number; fields: { key: string; value: number }[]; timestamp: number }[] = [];

  for (const cv of computedVars) {
    // Get or compile the function
    let fn = compiledFunctions.get(cv.name);
    if (fn === undefined) {
      try {
        const argNames = cv.inputs.map((inp) => inp.argName);
        // eslint-disable-next-line @typescript-eslint/no-implied-eval
        fn = new Function(...argNames, cv.expression) as (...args: number[]) => number;
        compiledFunctions.set(cv.name, fn);
      } catch {
        compiledFunctions.set(cv.name, null);
        continue;
      }
    }
    if (!fn) continue;

    // Get latest values for each input
    const argValues: number[] = [];
    let allAvailable = true;
    for (const input of cv.inputs) {
      const series = useTelemetryStore.getState().getSeriesArrays(input.variableKey);
      if (!series || series[0].length === 0) { allAvailable = false; break; }
      argValues.push(series[1][series[1].length - 1]);
    }
    if (!allAvailable) continue;

    try {
      const result = fn(...argValues);
      if (typeof result === "number" && isFinite(result)) {
        computedBatch.push({
          commandId: 0,
          fields: [{ key: cv.name, value: result }],
          timestamp,
        });
      }
    } catch { /* ignore runtime errors in user code */ }
  }

  if (computedBatch.length > 0) {
    useTelemetryStore.getState().pushDataBatch(computedBatch);
  }
}

/** Clear compiled function cache (call when computed variables change). */
export function clearComputedCache(): void {
  compiledFunctions.clear();
}

// ---------------------------------------------------------------------------
// Connect / Disconnect
// ---------------------------------------------------------------------------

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

export async function disconnectSerial(): Promise<void> {
  const store = useSerialStore.getState();

  readLoopAbortController?.abort();
  readLoopAbortController = null;
  stopFlushLoop();

  if (activeReader) {
    try { await activeReader.cancel(); } catch { /* already released */ }
    activeReader = null;
  }

  const port = store.port;
  if (port) {
    try { await port.close(); } catch { /* already closed */ }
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

// ---------------------------------------------------------------------------
// Send commands
// ---------------------------------------------------------------------------

/** Send a simple 2-byte command (backward compatible). */
export async function sendCommand(commandId: number, commandValue: number): Promise<void> {
  const store = useSerialStore.getState();
  const port = store.port;
  if (!port?.writable) return;

  const payload = new Uint8Array([commandId, commandValue]);
  const crc = calculateCrc8(payload);
  const payloadWithCrc = new Uint8Array([...payload, crc]);
  const encoded = cobsEncode(payloadWithCrc);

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

/** Send an action command with typed arguments. */
export async function sendActionCommand(
  commandId: number,
  args: { type: FieldType; value: number }[]
): Promise<void> {
  const store = useSerialStore.getState();
  const port = store.port;
  if (!port?.writable) return;

  let payloadSize = 1; // commandId byte
  for (const arg of args) payloadSize += FIELD_TYPE_SIZE[arg.type];

  const payload = new Uint8Array(payloadSize);
  const view = new DataView(payload.buffer);
  payload[0] = commandId;
  let offset = 1;
  for (const arg of args) {
    writeField(view, offset, arg.type, arg.value);
    offset += FIELD_TYPE_SIZE[arg.type];
  }

  const crc = calculateCrc8(payload);
  const withCrc = new Uint8Array(payloadSize + 1);
  withCrc.set(payload);
  withCrc[payloadSize] = crc;
  const encoded = cobsEncode(withCrc);
  const frame = new Uint8Array(encoded.length + 1);
  frame.set(encoded);
  frame[encoded.length] = FRAME_DELIMITER;

  const writer = port.writable.getWriter();
  try {
    await writer.write(frame);
    const argStr = args.map((a) => `${a.type}:${a.value}`).join(", ");
    store.addTerminalEntry({
      timestamp: performance.now(),
      direction: "tx",
      rawHex: bytesToHex(frame),
      decoded: `CMD 0x${commandId.toString(16).padStart(2, "0")} [${argStr}]`,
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
        const s = useSerialStore.getState();
        s.setError(message);
        s.setStatus("error");
        s.addTerminalEntry({
          timestamp: performance.now(),
          direction: "error",
          rawHex: "",
          decoded: `Read error: ${message}`,
        });
      }
    }
    activeReader = null;
  };

  run();
}

function drainFrames(ringBuffer: RingBuffer): void {
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const frame = ringBuffer.extractFrameUntil(FRAME_DELIMITER);
    if (!frame) break;
    if (frame.length === 0) continue;
    processFrame(frame);
  }
}

/**
 * Process a single COBS-encoded frame.
 * Uses configurable bitfield extractions from the schema.
 */
function processFrame(encodedFrame: Uint8Array): void {
  pendingPacketsReceived++;
  const rawHex = bytesToHex(encodedFrame);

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

  const commandId = decoded[0];
  const payloadBody = decoded.slice(1, decoded.length - 1);
  const decodedHex = bytesToHex(decoded);

  pendingTerminalEntries.push({
    timestamp: performance.now(),
    direction: "rx",
    rawHex,
    decoded: decodedHex,
  });

  const schemaStore = useSchemaStore.getState();
  const schema = schemaStore.schemas.find((s) => s.commandId === commandId);
  if (!schema) return;

  const parsedFields = parsePayload(payloadBody, schema.fields);
  if (!parsedFields) return;

  const timestamp = performance.now() / 1000;
  const allFields = [...parsedFields];

  // --- Configurable bitfield extractions ---
  if (schema.bitFields && schema.bitFields.length > 0) {
    const fieldMap = new Map(parsedFields.map((f) => [f.key, f.value]));
    for (const bf of schema.bitFields as BitFieldExtraction[]) {
      const sourceValue = fieldMap.get(bf.sourceField);
      if (sourceValue !== undefined) {
        const extracted = (Math.floor(sourceValue) >> bf.bitOffset) & ((1 << bf.bitWidth) - 1);
        allFields.push({ key: bf.key, value: extracted });
      }
    }
  }

  // --- Derived Euler angles for MSG_IMU (quaternion → roll/pitch/yaw) ---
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
  }

  pendingTelemetryPushes.push({ commandId, fields: allFields, timestamp });
}
