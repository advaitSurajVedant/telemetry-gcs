"use client";

import React, { useEffect, useRef } from "react";
import { useSerialStore, type TerminalLogEntry } from "@/lib/stores";

export default function TerminalWidget() {
  const terminalLog = useSerialStore((s) => s.terminalLog);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Auto-scroll to bottom
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [terminalLog]);

  return (
    <div className="h-full w-full flex flex-col bg-neutral-900 rounded-lg border border-neutral-700 overflow-hidden">
      <div className="px-3 py-1.5 text-xs font-semibold text-neutral-400 border-b border-neutral-700 shrink-0">
        Raw Terminal
      </div>
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-2 font-mono text-xs leading-5 space-y-0.5"
      >
        {terminalLog.length === 0 && (
          <div className="text-neutral-600 italic">No data yet…</div>
        )}
        {terminalLog.map((entry, i) => (
          <TerminalLine key={i} entry={entry} />
        ))}
      </div>
    </div>
  );
}

function TerminalLine({ entry }: { entry: TerminalLogEntry }) {
  const directionColors: Record<TerminalLogEntry["direction"], string> = {
    rx: "text-green-400",
    tx: "text-blue-400",
    info: "text-neutral-400",
    error: "text-red-400",
  };

  const directionLabels: Record<TerminalLogEntry["direction"], string> = {
    rx: "RX",
    tx: "TX",
    info: "──",
    error: "!!",
  };

  const timeStr = (entry.timestamp / 1000).toFixed(3);

  return (
    <div className="flex gap-2 whitespace-nowrap">
      <span className="text-neutral-600 w-16 shrink-0 text-right">
        {timeStr}
      </span>
      <span
        className={`w-6 shrink-0 font-bold ${directionColors[entry.direction]}`}
      >
        {directionLabels[entry.direction]}
      </span>
      {entry.rawHex && (
        <span className="text-neutral-500 truncate">{entry.rawHex}</span>
      )}
      {entry.decoded && (
        <span className={directionColors[entry.direction]}>
          → {entry.decoded}
        </span>
      )}
    </div>
  );
}
