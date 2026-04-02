"use client";

import React, { useState, useCallback, useRef, useEffect } from "react";
import {
  useComputedStore,
  useSchemaStore,
  useTelemetryStore,
  type ComputedVariableConfig,
} from "@/lib/stores";

export default function ComputedVariablePanel() {
  const variables = useComputedStore((s) => s.variables);
  const addVariable = useComputedStore((s) => s.addVariable);
  const removeVariable = useComputedStore((s) => s.removeVariable);
  const syncToApi = useComputedStore((s) => s.syncToApi);
  const syncFromApi = useComputedStore((s) => s.syncFromApi);
  const [isAdding, setIsAdding] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const handleSync = async (direction: "push" | "pull") => {
    setSyncing(true);
    setSyncMsg(null);
    try {
      if (direction === "push") await syncToApi();
      else await syncFromApi();
      setSyncMsg({ text: direction === "push" ? "Functions pushed to DB" : "Functions pulled from DB", ok: true });
    } catch {
      setSyncMsg({ text: `Failed to ${direction} functions`, ok: false });
    } finally {
      setSyncing(false);
      setTimeout(() => setSyncMsg(null), 3000);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-neutral-200">Computed Variables</h3>
        <button
          onClick={() => setIsAdding(true)}
          className="text-xs bg-blue-600 hover:bg-blue-500 text-white px-3 py-1 rounded transition-all duration-150 active:scale-95"
        >
          + Add Function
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

      <p className="text-[11px] text-neutral-500">
        Define custom JavaScript functions that compute new values from incoming
        telemetry. Computed values appear as plottable variables under Command ID 0.
      </p>

      {isAdding && (
        <ComputedVariableEditor
          onSave={(v) => { addVariable(v); setIsAdding(false); }}
          onCancel={() => setIsAdding(false)}
        />
      )}

      {variables.length === 0 && !isAdding && (
        <p className="text-xs text-neutral-500 italic">No computed variables defined.</p>
      )}

      {variables.map((v) => (
        <ComputedVariableCard key={v.name} variable={v} onRemove={() => removeVariable(v.name)} />
      ))}
    </div>
  );
}

function ComputedVariableCard({
  variable,
  onRemove,
}: {
  variable: ComputedVariableConfig;
  onRemove: () => void;
}) {
  const [testResult, setTestResult] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const handleTest = () => {
    try {
      const argNames = variable.inputs.map((inp) => inp.argName);
      // eslint-disable-next-line @typescript-eslint/no-implied-eval
      const fn = new Function(...argNames, variable.expression);

      // Get latest values for each input
      const argValues: number[] = variable.inputs.map((inp) => {
        const series = useTelemetryStore.getState().getSeriesArrays(inp.variableKey);
        if (!series || series[0].length === 0) return 0;
        return series[1][series[1].length - 1];
      });

      const result = fn(...argValues);
      setTestResult(`Result: ${typeof result === "number" ? result.toFixed(6) : String(result)}`);
    } catch (err) {
      setTestResult(`Error: ${err instanceof Error ? err.message : String(err)}`);
    }
    setTimeout(() => setTestResult(null), 3000);
  };

  return (
    <div className="bg-neutral-800/50 border border-neutral-700/50 rounded-lg overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 bg-neutral-800/80">
        <div>
          <span className="text-sm font-medium text-neutral-200">{variable.name}</span>
          <span className="ml-2 text-[10px] text-neutral-500">
            key: 0.{variable.name}
          </span>
        </div>
        <button onClick={() => setConfirmRemove(true)} className="text-[10px] text-red-400 hover:text-red-300 transition-all duration-150 active:scale-95">
          Remove
        </button>
        {confirmRemove && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setConfirmRemove(false)}>
            <div className="bg-neutral-800 border border-neutral-600 rounded-lg p-5 shadow-xl max-w-xs w-full mx-4" onClick={(e) => e.stopPropagation()}>
              <p className="text-sm text-neutral-200 mb-1">Delete Function</p>
              <p className="text-xs text-neutral-400 mb-4">Are you sure you want to delete <strong>{variable.name}</strong>? This will also remove it from the database.</p>
              <div className="flex justify-end gap-2">
                <button onClick={() => setConfirmRemove(false)} className="text-xs px-3 py-1.5 rounded bg-neutral-700 hover:bg-neutral-600 text-neutral-300 transition-all duration-150">Cancel</button>
                <button onClick={() => { onRemove(); setConfirmRemove(false); }} className="text-xs px-3 py-1.5 rounded bg-red-600 hover:bg-red-500 text-white transition-all duration-150">Delete</button>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="px-3 py-2 space-y-1">
        <div className="text-[11px] text-neutral-500">
          Inputs: {variable.inputs.map((inp) => `${inp.argName}=${inp.variableKey}`).join(", ")}
        </div>
        <pre className="text-[11px] text-neutral-400 bg-neutral-900/50 rounded p-2 overflow-x-auto font-mono whitespace-pre-wrap">
          {variable.expression}
        </pre>
        <div className="flex items-center gap-2">
          <button
            onClick={handleTest}
            className="text-[10px] text-blue-400 hover:text-blue-300 transition-all duration-150 active:scale-95"
          >
            Test
          </button>
          {testResult && (
            <span className={`text-[10px] ${testResult.startsWith("Error") ? "text-red-400" : "text-green-400"}`}>
              {testResult}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function ComputedVariableEditor({
  onSave,
  onCancel,
}: {
  onSave: (v: ComputedVariableConfig) => void;
  onCancel: () => void;
}) {
  const schemas = useSchemaStore((s) => s.schemas);
  const [name, setName] = useState("");
  const [inputs, setInputs] = useState<{ variableKey: string; argName: string }[]>([
    { variableKey: "", argName: "" },
  ]);
  const [expression, setExpression] = useState("return ");
  const [error, setError] = useState<string | null>(null);

  // All available variable keys
  const availableKeys: { key: string; label: string }[] = [];
  for (const schema of schemas) {
    for (const field of schema.fields) {
      availableKeys.push({
        key: `${schema.commandId}.${field.key}`,
        label: `${schema.label} → ${field.key}`,
      });
    }
    if (schema.bitFields) {
      for (const bf of schema.bitFields as { key: string; label?: string }[]) {
        availableKeys.push({
          key: `${schema.commandId}.${bf.key}`,
          label: `${schema.label} → ${bf.key} (bits)`,
        });
      }
    }
  }

  const addInput = () => setInputs([...inputs, { variableKey: "", argName: "" }]);
  const removeInput = (i: number) => setInputs(inputs.filter((_, idx) => idx !== i));

  const handleFileUpload = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = reader.result as string;
        setExpression(text);
      };
      reader.readAsText(file);
    },
    []
  );

  const handleSave = () => {
    if (!name.trim()) { setError("Name is required"); return; }
    if (inputs.some((inp) => !inp.variableKey || !inp.argName.trim())) {
      setError("All inputs need a variable and argument name");
      return;
    }

    // Validate the expression compiles
    try {
      const argNames = inputs.map((inp) => inp.argName.trim());
      // eslint-disable-next-line @typescript-eslint/no-implied-eval
      new Function(...argNames, expression);
    } catch (err) {
      setError(`Invalid expression: ${err instanceof Error ? err.message : String(err)}`);
      return;
    }

    onSave({
      name: name.trim(),
      inputs: inputs.map((inp) => ({
        variableKey: inp.variableKey,
        argName: inp.argName.trim(),
      })),
      expression,
    });
  };

  return (
    <div className="bg-neutral-800/50 border border-neutral-600 rounded-lg p-3 space-y-3">
      <div>
        <label className="text-xs text-neutral-400 mb-1 block">Output Variable Name</label>
        <input
          type="text"
          value={name}
          onChange={(e) => { setName(e.target.value); setError(null); }}
          placeholder="e.g. accel_magnitude"
          className="w-full bg-neutral-900 border border-neutral-700 rounded px-2 py-1 text-sm text-neutral-200 focus:border-blue-500 focus:outline-none"
        />
        <p className="text-[10px] text-neutral-600 mt-0.5">
          Will be accessible as variable key: 0.{name || "..."}
        </p>
      </div>

      <div>
        <label className="text-xs text-neutral-400 mb-1 block">Input Mappings</label>
        <div className="space-y-2">
          {inputs.map((inp, i) => (
            <div key={i} className="bg-neutral-900/50 border border-neutral-700/50 rounded p-2 space-y-1.5">
              <SearchableVariableSelect
                value={inp.variableKey}
                options={availableKeys}
                onChange={(val) => {
                  const next = [...inputs];
                  next[i] = { ...next[i], variableKey: val };
                  setInputs(next);
                }}
              />
              <div className="flex items-center gap-1.5">
                <span className="text-neutral-600 text-xs">→</span>
                <input
                  type="text"
                  value={inp.argName}
                  onChange={(e) => {
                    const next = [...inputs];
                    next[i] = { ...next[i], argName: e.target.value };
                    setInputs(next);
                  }}
                  placeholder="arg name"
                  className="flex-1 min-w-0 bg-neutral-900 border border-neutral-700 rounded px-2 py-1 text-xs text-neutral-200 focus:border-blue-500 focus:outline-none"
                />
                <button onClick={() => removeInput(i)} className="text-red-400 hover:text-red-300 text-sm px-1 transition-all duration-150 active:scale-90">×</button>
              </div>
            </div>
          ))}
        </div>
        <button onClick={addInput} className="mt-1 text-xs text-blue-400 hover:text-blue-300 transition-all duration-150 active:scale-95">
          + Add Input
        </button>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-xs text-neutral-400">JavaScript Function Body</label>
          <label className="text-[10px] text-blue-400 hover:text-blue-300 cursor-pointer transition-colors">
            Upload .js file
            <input type="file" accept=".js,.ts,.txt" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>
        <textarea
          value={expression}
          onChange={(e) => { setExpression(e.target.value); setError(null); }}
          rows={4}
          placeholder="return Math.sqrt(ax*ax + ay*ay + az*az);"
          className="w-full bg-neutral-900 border border-neutral-700 rounded px-2 py-2 text-xs text-neutral-200 font-mono resize-y focus:border-blue-500 focus:outline-none"
        />
        <p className="text-[10px] text-neutral-600 mt-0.5">
          Use input argument names as variables. Must include a <code className="text-neutral-500">return</code> statement.
        </p>
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}

      <div className="flex gap-2 justify-end">
        <button onClick={onCancel} className="text-xs text-neutral-400 hover:text-neutral-200 px-3 py-1 transition-all duration-150 active:scale-95">
          Cancel
        </button>
        <button onClick={handleSave} className="text-xs bg-green-600 hover:bg-green-500 text-white px-3 py-1 rounded transition-all duration-150 active:scale-95">
          Save
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Searchable variable select (combobox)
// ---------------------------------------------------------------------------

function SearchableVariableSelect({
  value,
  options,
  onChange,
}: {
  value: string;
  options: { key: string; label: string }[];
  onChange: (key: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const filtered = query
    ? options.filter(
        (o) =>
          o.label.toLowerCase().includes(query.toLowerCase()) ||
          o.key.toLowerCase().includes(query.toLowerCase())
      )
    : options;

  const selectedLabel = options.find((o) => o.key === value)?.label ?? "";

  return (
    <div ref={wrapRef} className="relative">
      <input
        type="text"
        value={open ? query : selectedLabel}
        placeholder="Search variables…"
        onFocus={() => { setOpen(true); setQuery(""); }}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        className="w-full bg-neutral-900 border border-neutral-700 rounded px-2 py-1 text-xs text-neutral-200 focus:border-blue-500 focus:outline-none"
      />
      {open && (
        <div className="absolute z-30 left-0 right-0 mt-1 max-h-40 overflow-y-auto bg-neutral-800 border border-neutral-700 rounded shadow-xl">
          {filtered.length === 0 && (
            <div className="px-2 py-1.5 text-[10px] text-neutral-500 italic">No matches</div>
          )}
          {filtered.map((o) => (
            <button
              key={o.key}
              onClick={() => { onChange(o.key); setOpen(false); setQuery(""); }}
              className={`w-full text-left px-2 py-1.5 text-xs hover:bg-neutral-700 transition-colors ${
                o.key === value ? "text-blue-400" : "text-neutral-300"
              }`}
            >
              {o.label}
              <span className="ml-1 text-[10px] text-neutral-600">{o.key}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
