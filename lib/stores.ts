/**
 * Telemetry data store — Zustand stores for serial state,
 * parsed telemetry data, schema configs, and terminal logs.
 */

import { create } from "zustand";

// ---------------------------------------------------------------------------
// Schema Store — defines how to parse each Command ID
// ---------------------------------------------------------------------------

export type FieldType =
  | "Uint8"
  | "Int8"
  | "Uint16"
  | "Int16"
  | "Uint32"
  | "Int32"
  | "Float32"
  | "Float64";

export interface SchemaField {
  key: string;
  type: FieldType;
}

export interface CommandSchema {
  commandId: number;
  label: string;
  fields: SchemaField[];
}

interface SchemaStoreState {
  schemas: CommandSchema[];
  addSchema: (schema: CommandSchema) => void;
  updateSchema: (commandId: number, schema: CommandSchema) => void;
  removeSchema: (commandId: number) => void;
  loadFromStorage: () => void;
}

const SCHEMA_STORAGE_KEY = "telemetry-schemas";

function persistSchemas(schemas: CommandSchema[]) {
  try {
    localStorage.setItem(SCHEMA_STORAGE_KEY, JSON.stringify(schemas));
  } catch {
    // localStorage unavailable (SSR)
  }
}

export const useSchemaStore = create<SchemaStoreState>((set, get) => ({
  schemas: [],
  addSchema: (schema) =>
    set((state) => {
      const next = [...state.schemas, schema];
      persistSchemas(next);
      return { schemas: next };
    }),
  updateSchema: (commandId, schema) =>
    set((state) => {
      const next = state.schemas.map((s) =>
        s.commandId === commandId ? schema : s
      );
      persistSchemas(next);
      return { schemas: next };
    }),
  removeSchema: (commandId) =>
    set((state) => {
      const next = state.schemas.filter((s) => s.commandId !== commandId);
      persistSchemas(next);
      return { schemas: next };
    }),
  loadFromStorage: () => {
    try {
      const raw = localStorage.getItem(SCHEMA_STORAGE_KEY);
      if (raw) {
        const schemas = JSON.parse(raw) as CommandSchema[];
        set({ schemas });
      } else {
        // First launch — load defaults from TeensyPilot protocol
        import("./teensy-protocol").then(({ DEFAULT_SCHEMAS }) => {
          set({ schemas: DEFAULT_SCHEMAS });
          persistSchemas(DEFAULT_SCHEMAS);
        });
      }
    } catch {
      // ignore parse errors
    }
  },
}));

// ---------------------------------------------------------------------------
// Telemetry Data Store — time-series ring buffer per variable
// ---------------------------------------------------------------------------

const MAX_POINTS_PER_VARIABLE = 5000;

export interface TelemetryVariable {
  /** Timestamps in seconds (performance.now() / 1000). */
  timestamps: Float64Array;
  /** Values for this variable. */
  values: Float64Array;
  /** Current write cursor (wraps at MAX_POINTS). */
  cursor: number;
  /** Total points written (may exceed MAX_POINTS). */
  totalWritten: number;
}

interface TelemetryDataState {
  /** Map from "commandId.fieldKey" to time-series data. */
  variables: Map<string, TelemetryVariable>;
  /** Lightweight counter bumped on each push — used for change detection. */
  dataVersion: number;
  /** Push a batch of data points, bumping version only once. */
  pushDataBatch: (
    items: { commandId: number; fields: { key: string; value: number }[]; timestamp: number }[]
  ) => void;
  /** Get ordered arrays [timestamps, values] for a variable key. */
  getSeriesArrays: (variableKey: string) => [number[], number[]] | null;
  /** Clear all stored data. */
  clearAll: () => void;
}

function ensureVariable(
  variables: Map<string, TelemetryVariable>,
  key: string
): TelemetryVariable {
  let v = variables.get(key);
  if (!v) {
    v = {
      timestamps: new Float64Array(MAX_POINTS_PER_VARIABLE),
      values: new Float64Array(MAX_POINTS_PER_VARIABLE),
      cursor: 0,
      totalWritten: 0,
    };
    variables.set(key, v);
  }
  return v;
}

export const useTelemetryStore = create<TelemetryDataState>((set, get) => ({
  variables: new Map(),
  dataVersion: 0,
  pushDataBatch: (items) => {
    const { variables } = get();
    for (const item of items) {
      for (const field of item.fields) {
        const variableKey = `${item.commandId}.${field.key}`;
        const v = ensureVariable(variables, variableKey);
        const idx = v.cursor % MAX_POINTS_PER_VARIABLE;
        v.timestamps[idx] = item.timestamp;
        v.values[idx] = field.value;
        v.cursor = (v.cursor + 1) % MAX_POINTS_PER_VARIABLE;
        v.totalWritten++;
      }
    }
    set({ dataVersion: get().dataVersion + 1 });
  },
  getSeriesArrays: (variableKey) => {
    const v = get().variables.get(variableKey);
    if (!v) return null;

    const count = Math.min(v.totalWritten, MAX_POINTS_PER_VARIABLE);
    const timestamps: number[] = new Array(count);
    const values: number[] = new Array(count);

    // Read in chronological order
    const startIdx =
      v.totalWritten <= MAX_POINTS_PER_VARIABLE
        ? 0
        : v.cursor;

    for (let i = 0; i < count; i++) {
      const idx = (startIdx + i) % MAX_POINTS_PER_VARIABLE;
      timestamps[i] = v.timestamps[idx];
      values[i] = v.values[idx];
    }
    return [timestamps, values];
  },
  clearAll: () => set({ variables: new Map(), dataVersion: 0 }),
}));

// ---------------------------------------------------------------------------
// Serial Connection Store
// ---------------------------------------------------------------------------

export type ConnectionStatus = "disconnected" | "connecting" | "connected" | "error";

export interface TerminalLogEntry {
  timestamp: number;
  direction: "rx" | "tx" | "info" | "error";
  rawHex: string;
  decoded?: string;
}

interface SerialStoreState {
  status: ConnectionStatus;
  port: SerialPort | null;
  errorMessage: string | null;
  baudRate: number;
  /** Rolling terminal log. */
  terminalLog: TerminalLogEntry[];
  /** Packet stats. */
  packetsReceived: number;
  packetsCrcFailed: number;

  setStatus: (status: ConnectionStatus) => void;
  setPort: (port: SerialPort | null) => void;
  setError: (message: string | null) => void;
  setBaudRate: (rate: number) => void;
  addTerminalEntry: (entry: TerminalLogEntry) => void;
  /** Batch-append terminal entries (single state update). */
  addTerminalEntries: (entries: TerminalLogEntry[]) => void;
  incrementPacketsReceived: () => void;
  incrementPacketsCrcFailed: () => void;
  /** Add a delta to packet counters (single state update). */
  addPacketStats: (received: number, crcFailed: number) => void;
  resetStats: () => void;
}

const MAX_TERMINAL_ENTRIES = 500;

export const useSerialStore = create<SerialStoreState>((set) => ({
  status: "disconnected",
  port: null,
  errorMessage: null,
  baudRate: 921600,
  terminalLog: [],
  packetsReceived: 0,
  packetsCrcFailed: 0,

  setStatus: (status) => set({ status }),
  setPort: (port) => set({ port }),
  setError: (message) => set({ errorMessage: message }),
  setBaudRate: (rate) => set({ baudRate: rate }),
  addTerminalEntry: (entry) =>
    set((state) => {
      const log = [...state.terminalLog, entry];
      if (log.length > MAX_TERMINAL_ENTRIES) {
        log.splice(0, log.length - MAX_TERMINAL_ENTRIES);
      }
      return { terminalLog: log };
    }),
  addTerminalEntries: (entries) =>
    set((state) => {
      if (entries.length === 0) return state;
      const log = state.terminalLog.length + entries.length > MAX_TERMINAL_ENTRIES
        ? [...state.terminalLog.slice(-(MAX_TERMINAL_ENTRIES - entries.length)), ...entries]
        : [...state.terminalLog, ...entries];
      return { terminalLog: log };
    }),
  incrementPacketsReceived: () =>
    set((state) => ({ packetsReceived: state.packetsReceived + 1 })),
  incrementPacketsCrcFailed: () =>
    set((state) => ({ packetsCrcFailed: state.packetsCrcFailed + 1 })),
  addPacketStats: (received, crcFailed) =>
    set((state) => ({
      packetsReceived: state.packetsReceived + received,
      packetsCrcFailed: state.packetsCrcFailed + crcFailed,
    })),
  resetStats: () => set({ packetsReceived: 0, packetsCrcFailed: 0 }),
}));
