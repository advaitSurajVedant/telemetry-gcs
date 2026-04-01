"use client";

import React, { useEffect, useRef, useCallback } from "react";
import { useSerialStore, type TerminalLogEntry } from "@/lib/stores";

export default function TerminalWidget() {
  const terminalLog = useSerialStore((s) => s.terminalLog);
  const clearTerminal = useSerialStore((s) => s.clearTerminal);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [terminalLog]);

  // Stop mousedown from propagating to react-grid-layout so text can be selected
  const stopDragPropagation = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
  }, []);

  return (
    <div className="h-full w-full flex flex-col bg-neutral-900 overflow-hidden">
      {/* Clear button bar */}
      <div className="flex items-center justify-end px-2 py-1 border-b border-neutral-800/40 shrink-0">
        <button
          onClick={clearTerminal}
          className="text-[10px] text-neutral-500 hover:text-neutral-300 transition-colors"
        >
          Clear
        </button>
      </div>
      <div
        ref={scrollRef}
        onMouseDown={stopDragPropagation}
        onPointerDown={stopDragPropagation}
        className="flex-1 overflow-y-auto p-2 font-mono text-[11px] leading-5 space-y-0.5 select-text cursor-text"
      >
        {terminalLog.length === 0 && (
          <div className="text-neutral-600 italic select-none">No data yet…</div>
        )}
        {terminalLog.slice(-200).map((entry, i) => (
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
