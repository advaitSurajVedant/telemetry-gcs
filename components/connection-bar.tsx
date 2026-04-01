"use client";

import React, { useState } from "react";
import { useSerialStore } from "@/lib/stores";
import { connectSerial, disconnectSerial, sendCommand } from "@/lib/serial-manager";
import { OUTGOING_COMMANDS, type CommandDef } from "@/lib/teensy-protocol";

/** Command button with visual click feedback */
function CommandButton({ cmd }: { cmd: CommandDef }) {
  const [firing, setFiring] = useState(false);

  const handleClick = async () => {
    setFiring(true);
    await sendCommand(cmd.id, cmd.defaultValue);
    setTimeout(() => setFiring(false), 300);
  };

  return (
    <button
      onClick={handleClick}
      className={`text-xs px-2.5 py-1 rounded font-medium transition-all duration-150 ${
        firing
          ? "bg-green-500 text-white scale-95 ring-2 ring-green-400/50"
          : "bg-neutral-700 hover:bg-neutral-600 active:bg-neutral-500 active:scale-95 text-neutral-200"
      }`}
      title={cmd.description}
    >
      {firing ? "✓ " : ""}{cmd.shortLabel}
    </button>
  );
}

export default function ConnectionBar() {
  const status = useSerialStore((s) => s.status);
  const baudRate = useSerialStore((s) => s.baudRate);
  const setBaudRate = useSerialStore((s) => s.setBaudRate);
  const errorMessage = useSerialStore((s) => s.errorMessage);
  const packetsReceived = useSerialStore((s) => s.packetsReceived);
  const packetsCrcFailed = useSerialStore((s) => s.packetsCrcFailed);

  const isConnected = status === "connected";
  const isConnecting = status === "connecting";

  const statusColor: Record<string, string> = {
    disconnected: "bg-neutral-500",
    connecting: "bg-yellow-500",
    connected: "bg-green-500",
    error: "bg-red-500",
  };

  return (
    <div className="flex items-center gap-4 bg-neutral-900 border-b border-neutral-700 px-4 py-2">
      {/* Status indicator */}
      <div className="flex items-center gap-2">
        <div
          className={`w-2.5 h-2.5 rounded-full ${statusColor[status]}`}
        />
        <span className="text-sm text-neutral-300 capitalize">{status}</span>
      </div>

      {/* Baud rate */}
      <div className="flex items-center gap-1">
        <label className="text-xs text-neutral-500">Baud:</label>
        <select
          value={baudRate}
          onChange={(e) => setBaudRate(Number(e.target.value))}
          disabled={isConnected || isConnecting}
          className="bg-neutral-800 border border-neutral-600 rounded px-2 py-0.5 text-xs text-neutral-200 disabled:opacity-50"
        >
          <option value={9600}>9600</option>
          <option value={115200}>115200</option>
          <option value={460800}>460800</option>
          <option value={921600}>921600</option>
          <option value={1000000}>1000000</option>
        </select>
      </div>

      {/* Connect / Disconnect */}
      {isConnected ? (
        <button
          onClick={disconnectSerial}
          className="text-xs bg-red-600 hover:bg-red-500 active:bg-red-700 active:scale-95 text-white px-3 py-1 rounded transition-all duration-100 font-medium"
        >
          Disconnect
        </button>
      ) : (
        <button
          onClick={connectSerial}
          disabled={isConnecting}
          className="text-xs bg-blue-600 hover:bg-blue-500 active:bg-blue-700 active:scale-95 text-white px-3 py-1 rounded transition-all duration-100 font-medium disabled:opacity-50 disabled:active:scale-100"
        >
          {isConnecting ? "Connecting…" : "Connect"}
        </button>
      )}

      {/* Quick commands from protocol definitions */}
      {isConnected && (
        <div className="flex items-center gap-1 ml-2">
          <span className="text-xs text-neutral-500">CMD:</span>
          {OUTGOING_COMMANDS.map((cmd) => (
            <CommandButton key={cmd.id} cmd={cmd} />
          ))}
        </div>
      )}

      {/* Packet stats */}
      <div className="ml-auto flex items-center gap-4 text-xs text-neutral-500">
        <span>
          RX: <span className="text-neutral-300">{packetsReceived}</span>
        </span>
        <span>
          CRC Fail:{" "}
          <span className={packetsCrcFailed > 0 ? "text-red-400" : "text-neutral-300"}>
            {packetsCrcFailed}
          </span>
        </span>
      </div>

      {/* Error message */}
      {errorMessage && (
        <div className="text-xs text-red-400 truncate max-w-xs">
          {errorMessage}
        </div>
      )}
    </div>
  );
}
