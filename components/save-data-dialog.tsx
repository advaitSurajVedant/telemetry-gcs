"use client";

import React, { useState } from "react";
import { useSchemaStore, useTelemetryStore, type CommandSchema } from "@/lib/stores";

interface SaveDataDialogProps {
  onClose: () => void;
}

export default function SaveDataDialog({ onClose }: SaveDataDialogProps) {
  const schemas = useSchemaStore((s) => s.schemas);
  const telemetryVars = useTelemetryStore((s) => s.variables);
  const getSeriesArrays = useTelemetryStore((s) => s.getSeriesArrays);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedSchemaIds, setSelectedSchemaIds] = useState<Set<number>>(
    () => new Set(schemas.map((s) => s.commandId))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const toggleSchema = (commandId: number) => {
    setSelectedSchemaIds((prev) => {
      const next = new Set(prev);
      if (next.has(commandId)) next.delete(commandId);
      else next.add(commandId);
      return next;
    });
  };

  // Count data points per schema
  const getSchemaPointCount = (schema: CommandSchema): number => {
    let total = 0;
    for (const field of schema.fields) {
      const key = `${schema.commandId}.${field.key}`;
      const v = telemetryVars.get(key);
      if (v) total += Math.min(v.totalWritten, 5000);
    }
    return total;
  };

  const totalPoints = schemas
    .filter((s) => selectedSchemaIds.has(s.commandId))
    .reduce((sum, s) => sum + getSchemaPointCount(s), 0);

  const handleSave = async () => {
    if (!name.trim()) {
      setError("Name is required");
      return;
    }
    if (selectedSchemaIds.size === 0) {
      setError("Select at least one schema");
      return;
    }

    setSaving(true);
    setError(null);

    try {
      // Gather selected schemas
      const selectedSchemas = schemas.filter((s) => selectedSchemaIds.has(s.commandId));

      // Gather telemetry data for selected schemas
      const data: Record<string, { timestamps: number[]; values: number[] }> = {};
      for (const schema of selectedSchemas) {
        for (const field of schema.fields) {
          const key = `${schema.commandId}.${field.key}`;
          const series = getSeriesArrays(key);
          if (series && series[0].length > 0) {
            data[key] = { timestamps: series[0], values: series[1] };
          }
        }
        // Include bitfield data
        if (schema.bitFields) {
          for (const bf of schema.bitFields) {
            const key = `${schema.commandId}.${bf.key}`;
            const series = getSeriesArrays(key);
            if (series && series[0].length > 0) {
              data[key] = { timestamps: series[0], values: series[1] };
            }
          }
        }
      }

      const res = await fetch("/api/telemetry-sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim(),
          schemas: selectedSchemas,
          data,
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to save");
      }

      setSaved(true);
      setTimeout(() => onClose(), 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save session");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center"
      onClick={onClose}
    >
      <div
        className="bg-neutral-900 border border-neutral-700 rounded-xl shadow-2xl w-[440px] max-h-[80vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-neutral-800">
          <h2 className="text-base font-semibold text-neutral-100">Save Telemetry Session</h2>
          <p className="text-[11px] text-neutral-500 mt-1">
            Save recorded data to the database for later analysis.
          </p>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Name */}
          <div>
            <label className="text-xs text-neutral-400 mb-1 block">Session Name *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => { setName(e.target.value); setError(null); }}
              placeholder="e.g. Flight Test #3"
              className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 focus:border-blue-500 focus:outline-none transition-colors"
              autoFocus
            />
          </div>

          {/* Description */}
          <div>
            <label className="text-xs text-neutral-400 mb-1 block">Description (optional)</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Notes about this session..."
              rows={2}
              className="w-full bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm text-neutral-200 resize-y focus:border-blue-500 focus:outline-none transition-colors"
            />
          </div>

          {/* Schema selection */}
          <div>
            <label className="text-xs text-neutral-400 mb-2 block">Schemas to Include</label>
            <div className="space-y-1.5">
              {schemas.length === 0 ? (
                <p className="text-xs text-neutral-500 italic">No schemas defined.</p>
              ) : (
                schemas.map((schema) => {
                  const points = getSchemaPointCount(schema);
                  const checked = selectedSchemaIds.has(schema.commandId);
                  return (
                    <label
                      key={schema.commandId}
                      className={`flex items-center gap-3 px-3 py-2 rounded-lg cursor-pointer border transition-all duration-150 ${
                        checked
                          ? "bg-blue-600/10 border-blue-600/30"
                          : "bg-neutral-800/50 border-neutral-700/50 hover:border-neutral-600"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSchema(schema.commandId)}
                        className="accent-blue-500"
                      />
                      <div className="flex-1 min-w-0">
                        <span className="text-sm text-neutral-200">{schema.label}</span>
                        <span className="ml-2 text-[10px] text-neutral-500">
                          ID {schema.commandId}
                        </span>
                      </div>
                      <span className="text-[10px] text-neutral-500 shrink-0">
                        {points > 0 ? `${points.toLocaleString()} pts` : "no data"}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          {/* Summary */}
          <div className="bg-neutral-800/50 border border-neutral-700/50 rounded-lg px-3 py-2">
            <div className="flex items-center justify-between text-xs text-neutral-400">
              <span>Schemas selected</span>
              <span className="text-neutral-200">{selectedSchemaIds.size} / {schemas.length}</span>
            </div>
            <div className="flex items-center justify-between text-xs text-neutral-400 mt-1">
              <span>Total data points</span>
              <span className="text-neutral-200">{totalPoints.toLocaleString()}</span>
            </div>
            <div className="flex items-center justify-between text-xs text-neutral-400 mt-1">
              <span>Timestamp</span>
              <span className="text-neutral-200">{new Date().toLocaleString()}</span>
            </div>
          </div>

          {error && <p className="text-xs text-red-400">{error}</p>}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-neutral-800 flex gap-2 justify-end">
          <button
            onClick={onClose}
            className="text-xs text-neutral-400 hover:text-neutral-200 px-4 py-2 rounded-lg border border-neutral-700 transition-all duration-150 active:scale-95"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            disabled={saving || saved}
            className={`text-xs font-medium px-4 py-2 rounded-lg transition-all duration-150 active:scale-95 ${
              saved
                ? "bg-green-600 text-white"
                : saving
                  ? "bg-blue-700 text-blue-300 cursor-wait"
                  : "bg-blue-600 hover:bg-blue-500 text-white"
            }`}
          >
            {saved ? "✓ Saved!" : saving ? "Saving..." : "Save Session"}
          </button>
        </div>
      </div>
    </div>
  );
}
