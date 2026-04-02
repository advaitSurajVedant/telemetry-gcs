"use client";

import React, { useState } from "react";
import {
  useSchemaStore,
  type CommandSchema,
  type FieldType,
  type SchemaField,
  type BitFieldExtraction,
} from "@/lib/stores";
import { FIELD_TYPE_SIZE } from "@/lib/schema-parser";

const FIELD_TYPES: FieldType[] = [
  "Uint8",
  "Int8",
  "Uint16",
  "Int16",
  "Uint32",
  "Int32",
  "Float32",
  "Float64",
];

/** Extended type list including bit-width unsigned int types */
const EXTENDED_FIELD_TYPES = [
  ...FIELD_TYPES,
  "Uint1" as const,
  "Uint2" as const,
  "Uint4" as const,
];

type ExtendedFieldType = FieldType | "Uint1" | "Uint2" | "Uint4";

const BIT_WIDTH_MAP: Record<string, number> = {
  Uint1: 1,
  Uint2: 2,
  Uint4: 4,
};

export default function SchemaManager() {
  const schemas = useSchemaStore((s) => s.schemas);
  const addSchema = useSchemaStore((s) => s.addSchema);
  const removeSchema = useSchemaStore((s) => s.removeSchema);
  const syncToApi = useSchemaStore((s) => s.syncToApi);
  const syncFromApi = useSchemaStore((s) => s.syncFromApi);
  const [isAdding, setIsAdding] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const handleSync = async (direction: "push" | "pull") => {
    setSyncing(true);
    setSyncMsg(null);
    try {
      if (direction === "push") await syncToApi();
      else await syncFromApi();
      setSyncMsg({ text: direction === "push" ? "Schemas pushed to DB" : "Schemas pulled from DB", ok: true });
    } catch {
      setSyncMsg({ text: `Failed to ${direction} schemas`, ok: false });
    } finally {
      setSyncing(false);
      setTimeout(() => setSyncMsg(null), 3000);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-neutral-200">
          Command Schemas
        </h3>
        <button
          onClick={() => setIsAdding(true)}
          className="text-[11px] bg-blue-600 hover:bg-blue-500 text-white px-2.5 py-1 rounded font-medium transition-all duration-150 active:scale-95"
        >
          + Add
        </button>
      </div>

      {/* Sync buttons */}
      <div className="flex gap-1.5">
        <button
          onClick={() => handleSync("push")}
          disabled={syncing}
          className="flex-1 text-[10px] bg-neutral-800 hover:bg-neutral-700 active:bg-neutral-600 text-neutral-400 px-2 py-1 rounded border border-neutral-700/50 transition-all duration-150 active:scale-95 disabled:opacity-40"
        >
          {syncing ? "…" : "Push to DB"}
        </button>
        <button
          onClick={() => handleSync("pull")}
          disabled={syncing}
          className="flex-1 text-[10px] bg-neutral-800 hover:bg-neutral-700 active:bg-neutral-600 text-neutral-400 px-2 py-1 rounded border border-neutral-700/50 transition-all duration-150 active:scale-95 disabled:opacity-40"
        >
          {syncing ? "…" : "Pull from DB"}
        </button>
      </div>

      {syncMsg && (
        <p className={`text-[10px] font-medium px-2 py-1 rounded ${syncMsg.ok ? "bg-green-900/40 text-green-400" : "bg-red-900/40 text-red-400"}`}>
          {syncMsg.ok ? "✓" : "✕"} {syncMsg.text}
        </p>
      )}

      {schemas.length === 0 && !isAdding && (
        <p className="text-xs text-neutral-500 italic">
          No schemas defined. Add one to start parsing incoming Command IDs.
        </p>
      )}

      {isAdding && (
        <SchemaEditor
          onSave={(schema) => {
            addSchema(schema);
            setIsAdding(false);
          }}
          onCancel={() => setIsAdding(false)}
        />
      )}

      {schemas.map((schema) => (
        <SchemaCard
          key={schema.commandId}
          schema={schema}
          onRemove={() => removeSchema(schema.commandId)}
        />
      ))}
    </div>
  );
}

function SchemaCard({
  schema,
  onRemove,
}: {
  schema: CommandSchema;
  onRemove: () => void;
}) {
  const [confirmRemove, setConfirmRemove] = useState(false);
  const totalBytes = schema.fields.reduce(
    (sum, f) => sum + FIELD_TYPE_SIZE[f.type],
    0
  );

  return (
    <div className="bg-neutral-800/80 border border-neutral-700/50 rounded-lg p-3">
      <div className="flex items-center justify-between mb-2">
        <div>
          <span className="text-sm font-bold text-neutral-100">
            {schema.label}
          </span>
          <span className="ml-2 text-[10px] text-neutral-500">
            ID: 0x{schema.commandId.toString(16).padStart(2, "0")} · {totalBytes}B
          </span>
        </div>
        <button
          onClick={() => setConfirmRemove(true)}
          className="text-[10px] text-red-400 hover:text-red-300 transition-all duration-150 active:scale-95"
        >
          Remove
        </button>
        {confirmRemove && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setConfirmRemove(false)}>
            <div className="bg-neutral-800 border border-neutral-600 rounded-lg p-5 shadow-xl max-w-xs w-full mx-4" onClick={(e) => e.stopPropagation()}>
              <p className="text-sm text-neutral-200 mb-1">Delete Schema</p>
              <p className="text-xs text-neutral-400 mb-4">Are you sure you want to delete <strong>{schema.label}</strong>? This will also remove it from the database.</p>
              <div className="flex justify-end gap-2">
                <button onClick={() => setConfirmRemove(false)} className="text-xs px-3 py-1.5 rounded bg-neutral-700 hover:bg-neutral-600 text-neutral-300 transition-all duration-150">Cancel</button>
                <button onClick={() => { onRemove(); setConfirmRemove(false); }} className="text-xs px-3 py-1.5 rounded bg-red-600 hover:bg-red-500 text-white transition-all duration-150">Delete</button>
              </div>
            </div>
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-1">
        {schema.fields.length === 0 && (
          <span className="text-[10px] text-neutral-500 italic">No payload</span>
        )}
        {schema.fields.map((field, i) => (
          <span
            key={i}
            className="text-[10px] bg-neutral-700/60 text-neutral-300 px-1.5 py-0.5 rounded"
          >
            {field.key}: {field.type}
          </span>
        ))}
      </div>
      {schema.bitFields && schema.bitFields.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {schema.bitFields.map((bf, i) => (
            <span
              key={i}
              className="text-[10px] bg-purple-900/40 text-purple-300 px-1.5 py-0.5 rounded"
            >
              {bf.label} [{bf.bitOffset}:{bf.bitWidth}b]
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function SchemaEditor({
  onSave,
  onCancel,
}: {
  onSave: (schema: CommandSchema) => void;
  onCancel: () => void;
}) {
  const [commandId, setCommandId] = useState("1");
  const [label, setLabel] = useState("");
  const [fields, setFields] = useState<{ key: string; type: ExtendedFieldType }[]>([]);

  const addField = () => {
    setFields([...fields, { key: "", type: "Float32" }]);
  };

  const removeField = (idx: number) => {
    setFields(fields.filter((_, i) => i !== idx));
  };

  const updateFieldKey = (idx: number, key: string) => {
    const next = [...fields];
    next[idx] = { ...next[idx], key };
    setFields(next);
  };

  const updateFieldType = (idx: number, type: ExtendedFieldType) => {
    const next = [...fields];
    next[idx] = { ...next[idx], type };
    setFields(next);
  };

  const handleSave = () => {
    const id = parseInt(commandId, 10);
    if (isNaN(id) || id < 0 || id > 255) return;
    if (!label.trim()) return;
    if (fields.length > 0 && fields.some((f) => !f.key.trim())) return;

    // Separate regular fields from bit-width fields
    const regularFields: SchemaField[] = [];
    const bitFields: BitFieldExtraction[] = [];
    let currentBitOffset = 0;
    // Track which source field each bit-width field will extract from
    // Bit-width types are packed into Uint8 fields
    let packSourceKey = "";
    let packBitOffset = 0;

    for (const f of fields) {
      const bitWidth = BIT_WIDTH_MAP[f.type];
      if (bitWidth) {
        // This is a bit-width type — auto-generate a source Uint8 field if needed
        if (!packSourceKey || packBitOffset + bitWidth > 8) {
          // Start a new pack byte
          packSourceKey = `_pack${regularFields.length}`;
          packBitOffset = 0;
          regularFields.push({ key: packSourceKey, type: "Uint8" });
        }
        bitFields.push({
          sourceField: packSourceKey,
          key: f.key.trim(),
          label: f.key.trim(),
          bitOffset: packBitOffset,
          bitWidth,
        });
        packBitOffset += bitWidth;
      } else {
        // Regular field — reset bit packing
        packSourceKey = "";
        packBitOffset = 0;
        regularFields.push({ key: f.key.trim(), type: f.type as FieldType });
      }
    }

    onSave({
      commandId: id,
      label: label.trim(),
      fields: regularFields,
      bitFields: bitFields.length > 0 ? bitFields : undefined,
    });
  };

  return (
    <div className="bg-neutral-800 border border-neutral-600 rounded-lg p-3 space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-xs text-neutral-400 block mb-1">
            Command ID (0-255)
          </label>
          <input
            type="number"
            min={0}
            max={255}
            value={commandId}
            onChange={(e) => setCommandId(e.target.value)}
            className="w-full bg-neutral-900 border border-neutral-600 rounded px-2 py-1 text-sm text-neutral-100"
          />
        </div>
        <div>
          <label className="text-xs text-neutral-400 block mb-1">Label</label>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. IMU Data"
            className="w-full bg-neutral-900 border border-neutral-600 rounded px-2 py-1 text-sm text-neutral-100"
          />
        </div>
      </div>

      <div>
        <label className="text-xs text-neutral-400 block mb-1">Fields</label>
        <div className="space-y-2">
          {fields.length === 0 && (
            <p className="text-[10px] text-neutral-500 italic">No fields — command will be sent with ID only.</p>
          )}
          {fields.map((field, i) => (
            <div key={i} className="bg-neutral-900/50 border border-neutral-700/50 rounded p-2 space-y-1.5">
              <div className="flex gap-2 items-center">
                <input
                  type="text"
                  value={field.key}
                  onChange={(e) => updateFieldKey(i, e.target.value)}
                  placeholder="Field name"
                  className="flex-1 min-w-0 bg-neutral-900 border border-neutral-600 rounded px-2 py-1 text-xs text-neutral-100 focus:border-blue-500 focus:outline-none"
                />
                <button
                  onClick={() => removeField(i)}
                  className="text-red-400 hover:text-red-300 text-sm px-1 transition-all duration-150 active:scale-90"
                >
                  ×
                </button>
              </div>
              <select
                value={field.type}
                onChange={(e) => updateFieldType(i, e.target.value as ExtendedFieldType)}
                className="w-full bg-neutral-900 border border-neutral-600 rounded px-2 py-1 text-xs text-neutral-100"
              >
                <optgroup label="Standard Types">
                  {FIELD_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </optgroup>
                <optgroup label="Bit-Width Unsigned">
                  <option value="Uint1">Uint1 (1-bit, 0–1)</option>
                  <option value="Uint2">Uint2 (2-bit, 0–3)</option>
                  <option value="Uint4">Uint4 (4-bit, 0–15)</option>
                </optgroup>
              </select>
              {BIT_WIDTH_MAP[field.type] && (
                <p className="text-[10px] text-purple-400">
                  {field.type}: {BIT_WIDTH_MAP[field.type]}-bit unsigned (0–{(1 << BIT_WIDTH_MAP[field.type]) - 1}). Auto-packed into Uint8 source bytes.
                </p>
              )}
            </div>
          ))}
        </div>
        <button
          onClick={addField}
          className="mt-1 text-[10px] text-blue-400 hover:text-blue-300 transition-all duration-150 active:scale-95"
        >
          + Add Field
        </button>
      </div>

      <div className="flex gap-2 justify-end">
        <button
          onClick={onCancel}
          className="text-xs text-neutral-400 hover:text-neutral-200 px-3 py-1 transition-all duration-150 active:scale-95"
        >
          Cancel
        </button>
        <button
          onClick={handleSave}
          className="text-xs bg-green-600 hover:bg-green-500 text-white px-3 py-1 rounded transition-all duration-150 active:scale-95"
        >
          Save Schema
        </button>
      </div>
    </div>
  );
}
