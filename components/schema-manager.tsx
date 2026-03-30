"use client";

import React, { useState } from "react";
import {
  useSchemaStore,
  type CommandSchema,
  type FieldType,
  type SchemaField,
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

export default function SchemaManager() {
  const schemas = useSchemaStore((s) => s.schemas);
  const addSchema = useSchemaStore((s) => s.addSchema);
  const removeSchema = useSchemaStore((s) => s.removeSchema);
  const [isAdding, setIsAdding] = useState(false);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-neutral-200">
          Command Schemas
        </h3>
        <button
          onClick={() => setIsAdding(true)}
          className="text-xs bg-blue-600 hover:bg-blue-500 text-white px-3 py-1 rounded"
        >
          + Add Schema
        </button>
      </div>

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
  const totalBytes = schema.fields.reduce(
    (sum, f) => sum + FIELD_TYPE_SIZE[f.type],
    0
  );

  return (
    <div className="bg-neutral-800 border border-neutral-700 rounded-lg p-3">
      <div className="flex items-center justify-between mb-2">
        <div>
          <span className="text-sm font-bold text-neutral-100">
            {schema.label}
          </span>
          <span className="ml-2 text-xs text-neutral-500">
            ID: 0x{schema.commandId.toString(16).padStart(2, "0")} · {totalBytes} bytes
          </span>
        </div>
        <button
          onClick={onRemove}
          className="text-xs text-red-400 hover:text-red-300"
        >
          Remove
        </button>
      </div>
      <div className="flex flex-wrap gap-1">
        {schema.fields.map((field, i) => (
          <span
            key={i}
            className="text-xs bg-neutral-700 text-neutral-300 px-2 py-0.5 rounded"
          >
            {field.key}: {field.type}
          </span>
        ))}
      </div>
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
  const [fields, setFields] = useState<SchemaField[]>([
    { key: "", type: "Float32" },
  ]);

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

  const updateFieldType = (idx: number, type: FieldType) => {
    const next = [...fields];
    next[idx] = { ...next[idx], type };
    setFields(next);
  };

  const handleSave = () => {
    const id = parseInt(commandId, 10);
    if (isNaN(id) || id < 0 || id > 255) return;
    if (!label.trim()) return;
    if (fields.some((f) => !f.key.trim())) return;

    onSave({
      commandId: id,
      label: label.trim(),
      fields: fields.map((f) => ({ key: f.key.trim(), type: f.type })),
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
        <div className="space-y-1">
          {fields.map((field, i) => (
            <div key={i} className="flex gap-2 items-center">
              <input
                type="text"
                value={field.key}
                onChange={(e) => updateFieldKey(i, e.target.value)}
                placeholder="Field name"
                className="flex-1 bg-neutral-900 border border-neutral-600 rounded px-2 py-1 text-sm text-neutral-100"
              />
              <select
                value={field.type}
                onChange={(e) =>
                  updateFieldType(i, e.target.value as FieldType)
                }
                className="bg-neutral-900 border border-neutral-600 rounded px-2 py-1 text-sm text-neutral-100"
              >
                {FIELD_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <button
                onClick={() => removeField(i)}
                className="text-red-400 hover:text-red-300 text-sm px-1"
              >
                ×
              </button>
            </div>
          ))}
        </div>
        <button
          onClick={addField}
          className="mt-1 text-xs text-blue-400 hover:text-blue-300"
        >
          + Add Field
        </button>
      </div>

      <div className="flex gap-2 justify-end">
        <button
          onClick={onCancel}
          className="text-xs text-neutral-400 hover:text-neutral-200 px-3 py-1"
        >
          Cancel
        </button>
        <button
          onClick={handleSave}
          className="text-xs bg-green-600 hover:bg-green-500 text-white px-3 py-1 rounded"
        >
          Save Schema
        </button>
      </div>
    </div>
  );
}
