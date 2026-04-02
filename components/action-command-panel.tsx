"use client";

import React, { useState } from "react";
import { useActionStore, type ActionCommand, type ActionArgument, type FieldType } from "@/lib/stores";
import { sendActionCommand } from "@/lib/serial-manager";
import { useSerialStore } from "@/lib/stores";

const FIELD_TYPES: FieldType[] = [
  "Uint8", "Int8", "Uint16", "Int16", "Uint32", "Int32", "Float32", "Float64",
];

export default function ActionCommandPanel() {
  const commands = useActionStore((s) => s.commands);
  const addCommand = useActionStore((s) => s.addCommand);
  const removeCommand = useActionStore((s) => s.removeCommand);
  const syncToApi = useActionStore((s) => s.syncToApi);
  const syncFromApi = useActionStore((s) => s.syncFromApi);
  const [isAdding, setIsAdding] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const handleSync = async (direction: "push" | "pull") => {
    setSyncing(true);
    setSyncMsg(null);
    try {
      if (direction === "push") await syncToApi();
      else await syncFromApi();
      setSyncMsg({ text: direction === "push" ? "Commands pushed to DB" : "Commands pulled from DB", ok: true });
    } catch {
      setSyncMsg({ text: `Failed to ${direction} commands`, ok: false });
    } finally {
      setSyncing(false);
      setTimeout(() => setSyncMsg(null), 3000);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-neutral-200">Action Commands</h3>
        <button
          onClick={() => setIsAdding(true)}
          className="text-xs bg-blue-600 hover:bg-blue-500 text-white px-3 py-1 rounded transition-all duration-150 active:scale-95"
        >
          + Add Command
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
        Define commands to send to the Teensy with typed arguments. Everyone on
        the team sees the same commands when a database is configured.
      </p>

      {isAdding && (
        <ActionCommandEditor
          onSave={(cmd) => { addCommand(cmd); setIsAdding(false); }}
          onCancel={() => setIsAdding(false)}
        />
      )}

      {commands.length === 0 && !isAdding && (
        <p className="text-xs text-neutral-500 italic">No action commands defined.</p>
      )}

      {commands.map((cmd) => (
        <ActionCommandCard key={cmd.commandId} command={cmd} onRemove={() => removeCommand(cmd.commandId)} />
      ))}
    </div>
  );
}

function ActionCommandCard({ command, onRemove }: { command: ActionCommand; onRemove: () => void }) {
  const status = useSerialStore((s) => s.status);
  const isConnected = status === "connected";
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [argValues, setArgValues] = useState<Record<string, string>>(() => {
    const vals: Record<string, string> = {};
    for (const arg of command.arguments as ActionArgument[]) {
      vals[arg.name] = String(arg.defaultValue);
    }
    return vals;
  });
  const [sending, setSending] = useState(false);

  const handleSend = async () => {
    const args = (command.arguments as ActionArgument[]).map((arg) => ({
      type: arg.type,
      value: parseFloat(argValues[arg.name]) || 0,
    }));
    setSending(true);
    await sendActionCommand(command.commandId, args);
    setTimeout(() => setSending(false), 300);
  };

  return (
    <div className="bg-neutral-800/50 border border-neutral-700/50 rounded-lg overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 bg-neutral-800/80">
        <div>
          <span className="text-sm font-medium text-neutral-200">{command.label}</span>
          <span className="ml-2 text-[10px] text-neutral-500">
            ID: 0x{command.commandId.toString(16).padStart(2, "0")}
          </span>
        </div>
        <button onClick={() => setConfirmRemove(true)} className="text-[10px] text-red-400 hover:text-red-300 transition-all duration-150 active:scale-95">
          Remove
        </button>
        {confirmRemove && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setConfirmRemove(false)}>
            <div className="bg-neutral-800 border border-neutral-600 rounded-lg p-5 shadow-xl max-w-xs w-full mx-4" onClick={(e) => e.stopPropagation()}>
              <p className="text-sm text-neutral-200 mb-1">Delete Command</p>
              <p className="text-xs text-neutral-400 mb-4">Are you sure you want to delete <strong>{command.label}</strong>? This will also remove it from the database.</p>
              <div className="flex justify-end gap-2">
                <button onClick={() => setConfirmRemove(false)} className="text-xs px-3 py-1.5 rounded bg-neutral-700 hover:bg-neutral-600 text-neutral-300 transition-all duration-150">Cancel</button>
                <button onClick={() => { onRemove(); setConfirmRemove(false); }} className="text-xs px-3 py-1.5 rounded bg-red-600 hover:bg-red-500 text-white transition-all duration-150">Delete</button>
              </div>
            </div>
          </div>
        )}
      </div>

      {command.description && (
        <p className="text-[11px] text-neutral-500 px-3 pt-1">{command.description}</p>
      )}

      <div className="px-3 py-2 space-y-1.5">
        {(command.arguments as ActionArgument[]).map((arg) => (
          <div key={arg.name} className="flex items-center gap-2">
            <label className="text-xs text-neutral-400 w-20 shrink-0 truncate" title={arg.name}>
              {arg.name}
            </label>
            <span className="text-[10px] text-neutral-600 w-14 shrink-0">{arg.type}</span>
            <input
              type="number"
              step="any"
              value={argValues[arg.name] ?? ""}
              onChange={(e) => setArgValues((prev) => ({ ...prev, [arg.name]: e.target.value }))}
              className="flex-1 min-w-0 bg-neutral-900 border border-neutral-700 rounded px-2 py-1 text-xs text-neutral-200 focus:border-blue-500 focus:outline-none transition-colors"
            />
          </div>
        ))}

        <button
          onClick={handleSend}
          disabled={!isConnected}
          className={`w-full mt-1 text-xs font-medium py-1.5 rounded transition-all duration-150 ${
            sending
              ? "bg-green-500 text-white scale-[0.98]"
              : isConnected
                ? "bg-blue-600 hover:bg-blue-500 text-white active:scale-[0.98]"
                : "bg-neutral-700 text-neutral-500 cursor-not-allowed"
          }`}
        >
          {sending ? "✓ Sent" : isConnected ? "Send Command" : "Not Connected"}
        </button>
      </div>
    </div>
  );
}

function ActionCommandEditor({
  onSave,
  onCancel,
}: {
  onSave: (cmd: ActionCommand) => void;
  onCancel: () => void;
}) {
  const [commandId, setCommandId] = useState("10");
  const [label, setLabel] = useState("");
  const [description, setDescription] = useState("");
  const [args, setArgs] = useState<ActionArgument[]>([]);

  const addArg = () => setArgs([...args, { name: "", type: "Uint8", defaultValue: 0 }]);
  const removeArg = (i: number) => setArgs(args.filter((_, idx) => idx !== i));

  const handleSave = () => {
    const id = parseInt(commandId, 10);
    if (isNaN(id) || id < 0 || id > 255) return;
    if (!label.trim()) return;
    // Only validate arg names if there are args
    if (args.length > 0 && args.some((a) => !a.name.trim())) return;
    onSave({
      commandId: id,
      label: label.trim(),
      description: description.trim(),
      arguments: args.map((a) => ({ name: a.name.trim(), type: a.type, defaultValue: a.defaultValue })),
    });
  };

  return (
    <div className="bg-neutral-800/50 border border-neutral-600 rounded-lg p-3 space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-xs text-neutral-400 mb-1 block">Command ID (0-255)</label>
          <input type="number" min={0} max={255} value={commandId}
            onChange={(e) => setCommandId(e.target.value)}
            className="w-full bg-neutral-900 border border-neutral-700 rounded px-2 py-1 text-sm text-neutral-200 focus:border-blue-500 focus:outline-none" />
        </div>
        <div>
          <label className="text-xs text-neutral-400 mb-1 block">Label</label>
          <input type="text" value={label} onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. Rotate"
            className="w-full bg-neutral-900 border border-neutral-700 rounded px-2 py-1 text-sm text-neutral-200 focus:border-blue-500 focus:outline-none" />
        </div>
      </div>

      <div>
        <label className="text-xs text-neutral-400 mb-1 block">Description</label>
        <input type="text" value={description} onChange={(e) => setDescription(e.target.value)}
          placeholder="What does this command do?"
          className="w-full bg-neutral-900 border border-neutral-700 rounded px-2 py-1 text-sm text-neutral-200 focus:border-blue-500 focus:outline-none" />
      </div>

      <div>
        <label className="text-xs text-neutral-400 mb-1 block">Arguments</label>
        <div className="space-y-2">
          {args.length === 0 && (
            <p className="text-[10px] text-neutral-500 italic">No arguments — command will be sent with ID only.</p>
          )}
          {args.map((arg, i) => (
            <div key={i} className="bg-neutral-900/50 border border-neutral-700/50 rounded p-2 space-y-1.5">
              <div className="flex gap-2 items-center">
                <input type="text" value={arg.name} placeholder="Arg name"
                  onChange={(e) => { const a = [...args]; a[i] = { ...a[i], name: e.target.value }; setArgs(a); }}
                  className="flex-1 min-w-0 bg-neutral-900 border border-neutral-700 rounded px-2 py-1 text-xs text-neutral-200 focus:border-blue-500 focus:outline-none" />
                <button onClick={() => removeArg(i)} className="text-red-400 hover:text-red-300 text-sm px-1 transition-all duration-150 active:scale-90">×</button>
              </div>
              <div className="flex gap-2 items-center">
                <select value={arg.type}
                  onChange={(e) => { const a = [...args]; a[i] = { ...a[i], type: e.target.value as FieldType }; setArgs(a); }}
                  className="flex-1 min-w-0 bg-neutral-900 border border-neutral-700 rounded px-2 py-1 text-xs text-neutral-200">
                  {FIELD_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
                <input type="number" step="any" value={arg.defaultValue} placeholder="Default"
                  onChange={(e) => { const a = [...args]; a[i] = { ...a[i], defaultValue: parseFloat(e.target.value) || 0 }; setArgs(a); }}
                  className="flex-1 min-w-0 bg-neutral-900 border border-neutral-700 rounded px-2 py-1 text-xs text-neutral-200 focus:border-blue-500 focus:outline-none" />
              </div>
            </div>
          ))}
        </div>
        <button onClick={addArg} className="mt-1 text-xs text-blue-400 hover:text-blue-300 transition-all duration-150 active:scale-95">+ Add Argument</button>
      </div>

      <div className="flex gap-2 justify-end">
        <button onClick={onCancel} className="text-xs text-neutral-400 hover:text-neutral-200 px-3 py-1 transition-all duration-150 active:scale-95">Cancel</button>
        <button onClick={handleSave} className="text-xs bg-green-600 hover:bg-green-500 text-white px-3 py-1 rounded transition-all duration-150 active:scale-95">Save</button>
      </div>
    </div>
  );
}
