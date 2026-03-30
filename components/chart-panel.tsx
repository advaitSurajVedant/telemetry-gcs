"use client";

import React, { useState } from "react";
import { useSchemaStore, useTelemetryStore } from "@/lib/stores";
import { Protocol } from "@/lib/teensy-protocol";
import ChartWidget from "./chart-widget";

interface ChartPanelProps {
  width: number;
  height: number;
  /** Unique panel ID for persisting config. */
  panelId: string;
}

/** Derived fields computed automatically in the serial pipeline. */
const DERIVED_FIELDS: { commandId: number; key: string; label: string }[] = [
  { commandId: Protocol.MSG_IMU, key: "roll", label: "IMU Data → roll (derived)" },
  { commandId: Protocol.MSG_IMU, key: "pitch", label: "IMU Data → pitch (derived)" },
  { commandId: Protocol.MSG_IMU, key: "yaw", label: "IMU Data → yaw (derived)" },
  { commandId: Protocol.MSG_IMU, key: "status_accel", label: "IMU Data → status_accel (derived)" },
  { commandId: Protocol.MSG_IMU, key: "status_gyro", label: "IMU Data → status_gyro (derived)" },
  { commandId: Protocol.MSG_IMU, key: "status_mag", label: "IMU Data → status_mag (derived)" },
];

export default function ChartPanel({ width, height, panelId }: ChartPanelProps) {
  const schemas = useSchemaStore((s) => s.schemas);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [isConfiguring, setIsConfiguring] = useState(false);

  // Build all available variable keys from schemas + derived fields
  const availableVariables: { key: string; label: string }[] = [];
  for (const schema of schemas) {
    for (const field of schema.fields) {
      availableVariables.push({
        key: `${schema.commandId}.${field.key}`,
        label: `${schema.label} → ${field.key}`,
      });
    }
  }
  for (const derived of DERIVED_FIELDS) {
    availableVariables.push({
      key: `${derived.commandId}.${derived.key}`,
      label: derived.label,
    });
  }

  const toggleKey = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const seriesLabels = selectedKeys.map((key) => {
    const match = availableVariables.find((v) => v.key === key);
    return match?.label ?? key;
  });

  if (isConfiguring) {
    return (
      <div className="h-full w-full bg-neutral-900 rounded-lg border border-neutral-700 p-3 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-semibold text-neutral-200">
            Select Variables
          </span>
          <button
            onClick={() => setIsConfiguring(false)}
            className="text-xs bg-blue-600 hover:bg-blue-500 text-white px-2 py-0.5 rounded"
          >
            Done
          </button>
        </div>
        <div className="flex-1 overflow-y-auto space-y-1">
          {availableVariables.length === 0 && (
            <p className="text-xs text-neutral-500 italic">
              No schemas defined. Add a schema first.
            </p>
          )}
          {availableVariables.map((v) => (
            <label
              key={v.key}
              className="flex items-center gap-2 text-xs text-neutral-300 cursor-pointer hover:bg-neutral-800 px-2 py-1 rounded"
            >
              <input
                type="checkbox"
                checked={selectedKeys.includes(v.key)}
                onChange={() => toggleKey(v.key)}
                className="accent-blue-500"
              />
              {v.label}
              <span className="text-neutral-600 ml-auto">{v.key}</span>
            </label>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full relative">
      <button
        onClick={() => setIsConfiguring(true)}
        className="absolute top-2 right-2 z-10 text-xs bg-neutral-700/80 hover:bg-neutral-600 text-neutral-300 px-2 py-0.5 rounded"
      >
        ⚙ Config
      </button>
      {selectedKeys.length > 0 ? (
        <ChartWidget
          variableKeys={selectedKeys}
          seriesLabels={seriesLabels}
          title={`Chart ${panelId}`}
          width={width}
          height={height}
        />
      ) : (
        <div className="h-full w-full bg-neutral-900 rounded-lg border border-neutral-700 flex items-center justify-center">
          <button
            onClick={() => setIsConfiguring(true)}
            className="text-sm text-neutral-500 hover:text-neutral-300"
          >
            Click ⚙ Config to select variables…
          </button>
        </div>
      )}
    </div>
  );
}
