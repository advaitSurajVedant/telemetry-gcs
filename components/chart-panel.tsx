"use client";

import React, { useState } from "react";
import { useSchemaStore, useComputedStore } from "@/lib/stores";
import { Protocol } from "@/lib/teensy-protocol";
import ChartWidget from "./chart-widget";

interface ChartPanelProps {
  panelId: string;
  isConfiguring: boolean;
  onToggleConfig: () => void;
  resetKey?: number;
  onLiveStateChange?: (isLive: boolean) => void;
}

/** Derived fields grouped by their parent command. */
const DERIVED_BY_COMMAND: Record<number, { key: string; label: string }[]> = {
  [Protocol.MSG_IMU]: [
    { key: "roll", label: "roll (derived)" },
    { key: "pitch", label: "pitch (derived)" },
    { key: "yaw", label: "yaw (derived)" },
  ],
};

interface VariableGroup {
  commandId: number;
  label: string;
  variables: { key: string; fieldName: string }[];
}

export default function ChartPanel({ panelId, isConfiguring, onToggleConfig, resetKey, onLiveStateChange }: ChartPanelProps) {
  const schemas = useSchemaStore((s) => s.schemas);
  const computedVars = useComputedStore((s) => s.variables);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [openGroups, setOpenGroups] = useState<Set<number>>(new Set());

  // Build groups organized by command
  const groups: VariableGroup[] = schemas.map((schema) => {
    const vars: { key: string; fieldName: string }[] = schema.fields.map((f) => ({
      key: `${schema.commandId}.${f.key}`,
      fieldName: f.key,
    }));
    // Append bitfield extractions
    if (schema.bitFields) {
      for (const bf of schema.bitFields) {
        vars.push({ key: `${schema.commandId}.${bf.key}`, fieldName: `${bf.label} (bit)` });
      }
    }
    // Append derived fields for this command
    const derived = DERIVED_BY_COMMAND[schema.commandId];
    if (derived) {
      for (const d of derived) {
        vars.push({ key: `${schema.commandId}.${d.key}`, fieldName: d.label });
      }
    }
    return { commandId: schema.commandId, label: schema.label, variables: vars };
  });

  // Add computed variables as their own group (commandId=0)
  if (computedVars.length > 0) {
    groups.push({
      commandId: 0,
      label: "Computed Variables",
      variables: computedVars.map((cv) => ({
        key: `0.${cv.name}`,
        fieldName: cv.name,
      })),
    });
  }

  const toggleGroup = (commandId: number) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(commandId)) next.delete(commandId);
      else next.add(commandId);
      return next;
    });
  };

  const toggleKey = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const selectAllInGroup = (group: VariableGroup) => {
    const allKeys = group.variables.map((v) => v.key);
    const allSelected = allKeys.every((k) => selectedKeys.includes(k));
    if (allSelected) {
      setSelectedKeys((prev) => prev.filter((k) => !allKeys.includes(k)));
    } else {
      setSelectedKeys((prev) => [...new Set([...prev, ...allKeys])]);
    }
  };

  const seriesLabels = selectedKeys.map((key) => {
    for (const g of groups) {
      const v = g.variables.find((v) => v.key === key);
      if (v) return `${g.label} → ${v.fieldName}`;
    }
    return key;
  });

  if (isConfiguring) {
    return (
      <div className="h-full w-full bg-neutral-900 p-3 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-semibold text-neutral-200">
            Select Variables
          </span>
          <div className="flex items-center gap-2">
            {selectedKeys.length > 0 && (
              <button
                onClick={() => setSelectedKeys([])}
                className="text-[10px] text-neutral-500 hover:text-neutral-300 transition-all duration-150 active:scale-95"
              >
                Clear All
              </button>
            )}
            <button
              onClick={onToggleConfig}
              className="text-xs bg-blue-600 hover:bg-blue-500 active:bg-blue-700 active:scale-95 text-white px-3 py-1 rounded font-medium transition-all duration-100"
            >
              Done
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto space-y-1">
          {groups.length === 0 && (
            <p className="text-xs text-neutral-500 italic">
              No schemas defined. Add a schema first.
            </p>
          )}
          {groups.map((group) => {
            const isOpen = openGroups.has(group.commandId);
            const selectedCount = group.variables.filter((v) => selectedKeys.includes(v.key)).length;
            const allSelected = selectedCount === group.variables.length && selectedCount > 0;

            return (
              <div key={group.commandId} className="border border-neutral-800 rounded-lg overflow-hidden">
                {/* Group header / dropdown toggle */}
                <button
                  onClick={() => toggleGroup(group.commandId)}
                  className="w-full flex items-center justify-between px-3 py-2 bg-neutral-800/50 hover:bg-neutral-800 transition-all duration-150 active:scale-[0.99] text-left"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-neutral-600 transition-transform" style={{ transform: isOpen ? "rotate(90deg)" : "rotate(0deg)" }}>
                      ▶
                    </span>
                    <span className="text-xs font-medium text-neutral-200">
                      {group.label}
                    </span>
                    <span className="text-[10px] text-neutral-600">
                      ID {group.commandId}
                    </span>
                  </div>
                  {selectedCount > 0 && (
                    <span className="text-[10px] bg-blue-600/30 text-blue-400 px-1.5 py-0.5 rounded-full">
                      {selectedCount}/{group.variables.length}
                    </span>
                  )}
                </button>

                {/* Expanded variable list */}
                {isOpen && (
                  <div className="px-2 py-1 space-y-0.5 bg-neutral-900/50">
                    {/* Select all toggle */}
                    <label
                      className="flex items-center gap-2 text-[10px] text-neutral-500 cursor-pointer hover:bg-neutral-800 px-2 py-1 rounded italic"
                      onClick={(e) => { e.preventDefault(); selectAllInGroup(group); }}
                    >
                      <input
                        type="checkbox"
                        checked={allSelected}
                        readOnly
                        className="accent-blue-500"
                      />
                      Select all
                    </label>
                    {group.variables.map((v) => (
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
                        <span>{v.fieldName}</span>
                        <span className="text-neutral-600 text-[10px] ml-auto">{v.key}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full">
      {selectedKeys.length > 0 ? (
        <ChartWidget
          variableKeys={selectedKeys}
          seriesLabels={seriesLabels}
          resetKey={resetKey}
          onLiveStateChange={onLiveStateChange}
        />
      ) : (
        <div className="h-full w-full bg-neutral-900 flex items-center justify-center">
          <button
            onClick={onToggleConfig}
            className="text-sm text-neutral-500 hover:text-neutral-300 transition-all duration-150 active:scale-95"
          >
            Click ⚙ to select variables…
          </button>
        </div>
      )}
    </div>
  );
}
