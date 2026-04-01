"use client";

import React from "react";
import { useSerialStore } from "@/lib/stores";
import { connectSerial, disconnectSerial } from "@/lib/serial-manager";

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
    connecting: "bg-yellow-500 animate-pulse",
    connected: "bg-green-500",
    error: "bg-red-500",
  };

  return (
    <div className="flex items-center gap-3 bg-neutral-900/95 border-b border-neutral-800/60 px-4 py-2">
      {/* Status indicator */}
      <div className="flex items-center gap-2">
        <div className={`w-2 h-2 rounded-full ${statusColor[status]}`} />
        <span className="text-[11px] font-medium text-neutral-400 capitalize">{status}</span>
      </div>

      {/* Baud rate */}
      <div className="flex items-center gap-1.5">
        <label className="text-[10px] text-neutral-600">Baud:</label>
        <select
          value={baudRate}
          onChange={(e) => setBaudRate(Number(e.target.value))}
          disabled={isConnected || isConnecting}
          className="bg-neutral-800 border border-neutral-700/50 rounded px-2 py-0.5 text-[11px] text-neutral-300 disabled:opacity-40 focus:outline-none focus:border-blue-500/50"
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
          className="text-[11px] bg-red-600/90 hover:bg-red-500 active:bg-red-700 active:scale-95 text-white px-3 py-1 rounded font-medium transition-all"
        >
          Disconnect
        </button>
      ) : (
        <button
          onClick={connectSerial}
          disabled={isConnecting}
          className="text-[11px] bg-blue-600/90 hover:bg-blue-500 active:bg-blue-700 active:scale-95 text-white px-3 py-1 rounded font-medium transition-all disabled:opacity-50"
        >
          {isConnecting ? "Connecting…" : "Connect"}
        </button>
      )}

      {/* Packet stats */}
      <div className="ml-auto flex items-center gap-4 text-[11px] text-neutral-500">
        <span>
          RX: <span className="text-neutral-300 font-medium">{packetsReceived}</span>
        </span>
        <span>
          CRC Fail:{" "}
          <span className={`font-medium ${packetsCrcFailed > 0 ? "text-red-400" : "text-neutral-300"}`}>
            {packetsCrcFailed}
          </span>
        </span>
      </div>

      {/* Error message */}
      {errorMessage && (
        <div className="text-[11px] text-red-400 truncate max-w-xs">
          {errorMessage}
        </div>
      )}
    </div>
  );
}
