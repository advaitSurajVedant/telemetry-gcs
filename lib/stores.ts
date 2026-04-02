/**
 * Telemetry data store — Zustand stores for serial state,
 * parsed telemetry data, schema configs, action commands,
 * computed variables, and terminal logs.
 */

import { create } from "zustand";

// ---------------------------------------------------------------------------
// Shared Types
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

export interface BitFieldExtraction {
  sourceField: string;
  key: string;
  label: string;
  bitOffset: number;
  bitWidth: number;
}

export interface CommandSchema {
  commandId: number;
  label: string;
  fields: SchemaField[];
  bitFields?: BitFieldExtraction[];
}

export interface ActionArgument {
  name: string;
  type: FieldType;
  defaultValue: number;
}

export interface ActionCommand {
  commandId: number;
  label: string;
  description: string;
  arguments: ActionArgument[];
}

export interface ComputedVariableInput {
  variableKey: string;
  argName: string;
}

export interface ComputedVariableConfig {
  name: string;
  inputs: ComputedVariableInput[];
  expression: string;
}

// ---------------------------------------------------------------------------
// Schema Store
// ---------------------------------------------------------------------------

interface SchemaStoreState {
  schemas: CommandSchema[];
  addSchema: (schema: CommandSchema) => void;
  updateSchema: (commandId: number, schema: CommandSchema) => void;
  removeSchema: (commandId: number) => void;
  setSchemas: (schemas: CommandSchema[]) => void;
  loadFromStorage: () => void;
  syncToApi: () => Promise<void>;
  syncFromApi: () => Promise<void>;
}

const SCHEMA_STORAGE_KEY = "telemetry-schemas";

function persistSchemas(schemas: CommandSchema[]) {
  try {
    localStorage.setItem(SCHEMA_STORAGE_KEY, JSON.stringify(schemas));
  } catch { /* SSR */ }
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
      const next = state.schemas.map((s) => (s.commandId === commandId ? schema : s));
      persistSchemas(next);
      return { schemas: next };
    }),
  removeSchema: (commandId) =>
    set((state) => {
      const next = state.schemas.filter((s) => s.commandId !== commandId);
      persistSchemas(next);
      fetch(`/api/schemas?commandId=${commandId}`, { method: "DELETE" }).catch(() => {});
      return { schemas: next };
    }),
  setSchemas: (schemas) => {
    persistSchemas(schemas);
    set({ schemas });
  },
  loadFromStorage: () => {
    try {
      const raw = localStorage.getItem(SCHEMA_STORAGE_KEY);
      if (raw) {
        set({ schemas: JSON.parse(raw) as CommandSchema[] });
      } else {
        import("./teensy-protocol").then(({ DEFAULT_SCHEMAS }) => {
          set({ schemas: DEFAULT_SCHEMAS });
          persistSchemas(DEFAULT_SCHEMAS);
        });
      }
    } catch { /* ignore */ }
    // Background sync from API
    get().syncFromApi();
  },
  syncToApi: async () => {
    try {
      for (const schema of get().schemas) {
        await fetch("/api/schemas", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(schema),
        });
      }
    } catch { /* API not available */ }
  },
  syncFromApi: async () => {
    try {
      const res = await fetch("/api/schemas");
      if (res.ok) {
        const apiSchemas = (await res.json()) as CommandSchema[];
        if (apiSchemas.length > 0) {
          set({ schemas: apiSchemas });
          persistSchemas(apiSchemas);
        }
      }
    } catch { /* API not available, keep local */ }
  },
}));

// ---------------------------------------------------------------------------
// Telemetry Data Store — time-series ring buffer per variable
// ---------------------------------------------------------------------------

const MAX_POINTS_PER_VARIABLE = 5000;

export interface TelemetryVariable {
  timestamps: Float64Array;
  values: Float64Array;
  cursor: number;
  totalWritten: number;
}

interface TelemetryDataState {
  variables: Map<string, TelemetryVariable>;
  dataVersion: number;
  pushDataBatch: (
    items: { commandId: number; fields: { key: string; value: number }[]; timestamp: number }[]
  ) => void;
  getSeriesArrays: (variableKey: string) => [number[], number[]] | null;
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
    const startIdx = v.totalWritten <= MAX_POINTS_PER_VARIABLE ? 0 : v.cursor;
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
// Action Command Store
// ---------------------------------------------------------------------------

const ACTION_STORAGE_KEY = "telemetry-action-commands";

interface ActionStoreState {
  commands: ActionCommand[];
  addCommand: (cmd: ActionCommand) => void;
  updateCommand: (commandId: number, cmd: ActionCommand) => void;
  removeCommand: (commandId: number) => void;
  loadFromStorage: () => void;
  syncToApi: () => Promise<void>;
  syncFromApi: () => Promise<void>;
}

function persistActions(commands: ActionCommand[]) {
  try {
    localStorage.setItem(ACTION_STORAGE_KEY, JSON.stringify(commands));
  } catch { /* SSR */ }
}

export const useActionStore = create<ActionStoreState>((set, get) => ({
  commands: [],
  addCommand: (cmd) =>
    set((state) => {
      const next = [...state.commands, cmd];
      persistActions(next);
      return { commands: next };
    }),
  updateCommand: (commandId, cmd) =>
    set((state) => {
      const next = state.commands.map((c) => (c.commandId === commandId ? cmd : c));
      persistActions(next);
      return { commands: next };
    }),
  removeCommand: (commandId) =>
    set((state) => {
      const next = state.commands.filter((c) => c.commandId !== commandId);
      persistActions(next);
      fetch(`/api/action-commands?commandId=${commandId}`, { method: "DELETE" }).catch(() => {});
      return { commands: next };
    }),
  loadFromStorage: () => {
    try {
      const raw = localStorage.getItem(ACTION_STORAGE_KEY);
      if (raw) {
        set({ commands: JSON.parse(raw) as ActionCommand[] });
      } else {
        import("./teensy-protocol").then(({ DEFAULT_ACTION_COMMANDS }) => {
          set({ commands: DEFAULT_ACTION_COMMANDS });
          persistActions(DEFAULT_ACTION_COMMANDS);
        });
      }
    } catch { /* ignore */ }
    get().syncFromApi();
  },
  syncToApi: async () => {
    try {
      for (const cmd of get().commands) {
        await fetch("/api/action-commands", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(cmd),
        });
      }
    } catch { /* API not available */ }
  },
  syncFromApi: async () => {
    try {
      const res = await fetch("/api/action-commands");
      if (res.ok) {
        const apiCmds = (await res.json()) as ActionCommand[];
        if (apiCmds.length > 0) {
          set({ commands: apiCmds });
          persistActions(apiCmds);
        }
      }
    } catch { /* keep local */ }
  },
}));

// ---------------------------------------------------------------------------
// Computed Variable Store
// ---------------------------------------------------------------------------

const COMPUTED_STORAGE_KEY = "telemetry-computed-vars";

interface ComputedStoreState {
  variables: ComputedVariableConfig[];
  addVariable: (v: ComputedVariableConfig) => void;
  removeVariable: (name: string) => void;
  loadFromStorage: () => void;
  syncToApi: () => Promise<void>;
  syncFromApi: () => Promise<void>;
}

function persistComputed(variables: ComputedVariableConfig[]) {
  try {
    localStorage.setItem(COMPUTED_STORAGE_KEY, JSON.stringify(variables));
  } catch { /* SSR */ }
}

export const useComputedStore = create<ComputedStoreState>((set, get) => ({
  variables: [],
  addVariable: (v) =>
    set((state) => {
      const next = [...state.variables, v];
      persistComputed(next);
      // Also push to API
      fetch("/api/computed-variables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(v),
      }).catch(() => {});
      return { variables: next };
    }),
  removeVariable: (name) =>
    set((state) => {
      const next = state.variables.filter((v) => v.name !== name);
      persistComputed(next);
      fetch(`/api/computed-variables?name=${encodeURIComponent(name)}`, {
        method: "DELETE",
      }).catch(() => {});
      return { variables: next };
    }),
  loadFromStorage: () => {
    try {
      const raw = localStorage.getItem(COMPUTED_STORAGE_KEY);
      if (raw) set({ variables: JSON.parse(raw) as ComputedVariableConfig[] });
    } catch { /* ignore */ }
    get().syncFromApi();
  },
  syncToApi: async () => {
    try {
      for (const v of get().variables) {
        await fetch("/api/computed-variables", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(v),
        });
      }
    } catch { /* API not available */ }
  },
  syncFromApi: async () => {
    try {
      const res = await fetch("/api/computed-variables");
      if (res.ok) {
        const apiVars = (await res.json()) as ComputedVariableConfig[];
        if (apiVars.length > 0) {
          set({ variables: apiVars });
          persistComputed(apiVars);
        }
      }
    } catch { /* keep local */ }
  },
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
  terminalLog: TerminalLogEntry[];
  packetsReceived: number;
  packetsCrcFailed: number;

  setStatus: (status: ConnectionStatus) => void;
  setPort: (port: SerialPort | null) => void;
  setError: (message: string | null) => void;
  setBaudRate: (rate: number) => void;
  addTerminalEntry: (entry: TerminalLogEntry) => void;
  addTerminalEntries: (entries: TerminalLogEntry[]) => void;
  incrementPacketsReceived: () => void;
  incrementPacketsCrcFailed: () => void;
  addPacketStats: (received: number, crcFailed: number) => void;
  clearTerminal: () => void;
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
      if (log.length > MAX_TERMINAL_ENTRIES) log.splice(0, log.length - MAX_TERMINAL_ENTRIES);
      return { terminalLog: log };
    }),
  addTerminalEntries: (entries) =>
    set((state) => {
      if (entries.length === 0) return state;
      const log =
        state.terminalLog.length + entries.length > MAX_TERMINAL_ENTRIES
          ? [...state.terminalLog.slice(-(MAX_TERMINAL_ENTRIES - entries.length)), ...entries]
          : [...state.terminalLog, ...entries];
      return { terminalLog: log };
    }),
  incrementPacketsReceived: () => set((s) => ({ packetsReceived: s.packetsReceived + 1 })),
  incrementPacketsCrcFailed: () => set((s) => ({ packetsCrcFailed: s.packetsCrcFailed + 1 })),
  addPacketStats: (received, crcFailed) =>
    set((s) => ({
      packetsReceived: s.packetsReceived + received,
      packetsCrcFailed: s.packetsCrcFailed + crcFailed,
    })),
  clearTerminal: () => set({ terminalLog: [] }),
  resetStats: () => set({ packetsReceived: 0, packetsCrcFailed: 0 }),
}));

// ---------------------------------------------------------------------------
// Session Data Store — for viewing saved telemetry sessions
// ---------------------------------------------------------------------------

export type AppMode = "live" | "session";

export interface SessionSummary {
  id: string;
  name: string;
  description: string;
  savedAt: string;
}

export interface SessionData {
  id: string;
  name: string;
  description: string;
  schemas: CommandSchema[];
  data: Record<string, { timestamps: number[]; values: number[] }>;
  savedAt: string;
}

interface SessionStoreState {
  mode: AppMode;
  sessions: SessionSummary[];
  /** Cache of fully-loaded sessions keyed by id */
  loadedSessions: Record<string, SessionData>;
  /** Set of session ids currently being fetched */
  loadingIds: Set<string>;
  setMode: (mode: AppMode) => void;
  fetchSessions: () => Promise<void>;
  loadSession: (id: string) => Promise<void>;
  getSession: (id: string) => SessionData | undefined;
  getSessionSeries: (sessionId: string, variableKey: string) => [number[], number[]] | null;
}

export const useSessionStore = create<SessionStoreState>((set, get) => ({
  mode: "live",
  sessions: [],
  loadedSessions: {},
  loadingIds: new Set(),
  setMode: (mode) => set({ mode }),
  fetchSessions: async () => {
    try {
      const res = await fetch("/api/telemetry-sessions");
      if (res.ok) {
        set({ sessions: await res.json() });
      }
    } catch { /* ignore */ }
  },
  loadSession: async (id) => {
    // Already loaded or loading
    if (get().loadedSessions[id] || get().loadingIds.has(id)) return;
    set({ loadingIds: new Set([...get().loadingIds, id]) });
    try {
      const res = await fetch(`/api/telemetry-sessions?id=${encodeURIComponent(id)}`);
      if (res.ok) {
        const session = await res.json();
        const next = { ...get().loadedSessions, [id]: session };
        const ids = new Set(get().loadingIds);
        ids.delete(id);
        set({ loadedSessions: next, loadingIds: ids });
      } else {
        const ids = new Set(get().loadingIds);
        ids.delete(id);
        set({ loadingIds: ids });
      }
    } catch {
      const ids = new Set(get().loadingIds);
      ids.delete(id);
      set({ loadingIds: ids });
    }
  },
  getSession: (id) => get().loadedSessions[id],
  getSessionSeries: (sessionId, variableKey) => {
    const session = get().loadedSessions[sessionId];
    if (!session) return null;
    const entry = session.data[variableKey];
    if (!entry || entry.timestamps.length === 0) return null;
    return [entry.timestamps, entry.values];
  },
}));
