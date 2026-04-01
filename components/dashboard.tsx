"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  ResponsiveGridLayout,
  useContainerWidth,
  type Layout,
  type Layouts,
} from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";

import ConnectionBar from "@/components/connection-bar";
import SchemaManager from "@/components/schema-manager";
import ActionCommandPanel from "@/components/action-command-panel";
import ComputedVariablePanel from "@/components/computed-variable-panel";
import ChartPanel from "@/components/chart-panel";
import TerminalWidget from "@/components/terminal-widget";
import { useSchemaStore, useActionStore, useComputedStore } from "@/lib/stores";
import { exportTelemetryCSV } from "@/lib/csv-export";
import SaveDataDialog from "@/components/save-data-dialog";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface WidgetConfig {
  id: string;
  type: "chart" | "terminal";
}

type SidebarTab = "schemas" | "commands" | "functions" | null;

const DEFAULT_WIDGETS: WidgetConfig[] = [
  { id: "chart-1", type: "chart" },
  { id: "terminal-1", type: "terminal" },
];

const DEFAULT_LAYOUTS: Layouts = {
  lg: [
    { i: "chart-1", x: 0, y: 0, w: 8, h: 6, minW: 3, minH: 3 },
    { i: "terminal-1", x: 8, y: 0, w: 4, h: 6, minW: 3, minH: 3 },
  ],
};

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export default function Dashboard() {
  const loadSchemas = useSchemaStore((s) => s.loadFromStorage);
  const loadActions = useActionStore((s) => s.loadFromStorage);
  const loadComputed = useComputedStore((s) => s.loadFromStorage);
  const { containerRef, width: gridWidth } = useContainerWidth();
  const [widgets, setWidgets] = useState<WidgetConfig[]>(DEFAULT_WIDGETS);
  const [layouts, setLayouts] = useState<Layouts>(DEFAULT_LAYOUTS);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>(null);
  const [nextId, setNextId] = useState(2);
  const [configuringWidgets, setConfiguringWidgets] = useState<Set<string>>(new Set());
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [liveStates, setLiveStates] = useState<Record<string, boolean>>({});
  const [resetCounters, setResetCounters] = useState<Record<string, number>>({});

  useEffect(() => { loadSchemas(); loadActions(); loadComputed(); }, [loadSchemas, loadActions, loadComputed]);

  const onLayoutChange = useCallback(
    (_currentLayout: Layout[], allLayouts: Layouts) => {
      setLayouts(allLayouts);
    },
    []
  );

  const addChart = () => {
    const id = `chart-${nextId}`;
    setNextId((n) => n + 1);
    setWidgets((prev) => [...prev, { id, type: "chart" }]);
    setLayouts((prev) => ({
      ...prev,
      lg: [...(prev.lg || []), { i: id, x: 0, y: Infinity, w: 6, h: 6, minW: 3, minH: 3 }],
    }));
  };

  const addTerminal = () => {
    const id = `terminal-${nextId}`;
    setNextId((n) => n + 1);
    setWidgets((prev) => [...prev, { id, type: "terminal" }]);
    setLayouts((prev) => ({
      ...prev,
      lg: [...(prev.lg || []), { i: id, x: 0, y: Infinity, w: 4, h: 6, minW: 3, minH: 3 }],
    }));
  };

  const removeWidget = (id: string) => {
    setWidgets((prev) => prev.filter((w) => w.id !== id));
    setLayouts((prev) => {
      const next: Layouts = {};
      for (const [bp, items] of Object.entries(prev)) {
        next[bp] = (items as Layout[]).filter((l: Layout) => l.i !== id);
      }
      return next;
    });
  };

  const toggleConfig = (id: string) => {
    setConfiguringWidgets((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleSidebar = (tab: SidebarTab) => {
    setSidebarTab((prev) => (prev === tab ? null : tab));
  };

  const handleGoLive = (widgetId: string) => {
    setResetCounters((prev) => ({ ...prev, [widgetId]: (prev[widgetId] || 0) + 1 }));
    setLiveStates((prev) => ({ ...prev, [widgetId]: true }));
  };

  return (
    <div className="flex flex-col h-screen bg-neutral-950 text-neutral-100">
      <ConnectionBar />

      {/* Toolbar */}
      <div className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-900/80 border-b border-neutral-800/60">
        {/* Widget add buttons */}
        <div className="flex items-center gap-1.5 mr-3">
          <ToolbarBtn onClick={addChart}>+ Chart</ToolbarBtn>
          <ToolbarBtn onClick={addTerminal}>+ Terminal</ToolbarBtn>
        </div>

        <div className="w-px h-5 bg-neutral-700/40" />

        {/* Sidebar tab toggles */}
        <div className="flex items-center gap-1 mx-2">
          <ToolbarToggle active={sidebarTab === "schemas"} onClick={() => toggleSidebar("schemas")}>
            Schemas
          </ToolbarToggle>
          <ToolbarToggle active={sidebarTab === "commands"} onClick={() => toggleSidebar("commands")}>
            Commands
          </ToolbarToggle>
          <ToolbarToggle active={sidebarTab === "functions"} onClick={() => toggleSidebar("functions")}>
            Functions
          </ToolbarToggle>
        </div>

        <div className="w-px h-5 bg-neutral-700/40" />

        {/* Export & Save */}
        <ToolbarBtn onClick={exportTelemetryCSV} title="Export all telemetry data to CSV">
          Export CSV
        </ToolbarBtn>
        <ToolbarBtn onClick={() => setShowSaveDialog(true)} title="Save telemetry session to database">
          Save Data
        </ToolbarBtn>
      </div>

      {/* Main area */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        {sidebarTab && (
          <div className="w-80 shrink-0 bg-neutral-900/95 border-r border-neutral-800/60 overflow-y-auto">
            <div className="p-4">
              {sidebarTab === "schemas" && <SchemaManager />}
              {sidebarTab === "commands" && <ActionCommandPanel />}
              {sidebarTab === "functions" && <ComputedVariablePanel />}
            </div>
          </div>
        )}

        {/* Grid area */}
        <div ref={containerRef} className="flex-1 overflow-auto p-3">
          <ResponsiveGridLayout
            className="layout"
            width={gridWidth}
            layouts={layouts}
            breakpoints={{ lg: 996, md: 768, sm: 480 }}
            cols={{ lg: 12, md: 8, sm: 4 }}
            rowHeight={60}
            onLayoutChange={onLayoutChange}
            draggableHandle=".drag-handle"
            compactType="vertical"
          >
            {widgets.map((widget) => {
              const isChart = widget.type === "chart";
              const isLive = liveStates[widget.id] !== false;

              return (
                <div key={widget.id} className="widget-card relative flex flex-col h-full rounded-lg border border-neutral-700/50 bg-neutral-900 shadow-lg shadow-black/20 overflow-hidden">
                  {/* --- Header --- */}
                  <div className="drag-handle flex items-center h-9 px-3 bg-neutral-800/90 cursor-move select-none shrink-0 gap-2 border-b border-neutral-700/40">
                    {/* Drag icon + label */}
                    <span className="text-neutral-600 text-xs select-none">⠿</span>
                    <span className="text-[11px] font-medium text-neutral-400 truncate flex-1">
                      {isChart ? "Chart" : "Terminal"}
                    </span>

                    {/* Chart: Go Live button */}
                    {isChart && !isLive && (
                      <button
                        onClick={(e) => { e.stopPropagation(); handleGoLive(widget.id); }}
                        onMouseDown={(e) => e.stopPropagation()}
                        className="text-[10px] font-medium px-2 py-0.5 rounded bg-blue-600/80 hover:bg-blue-500 text-white transition-all duration-150 active:scale-95"
                      >
                        ▶ Follow
                      </button>
                    )}

                    {/* Chart: Config toggle */}
                    {isChart && (
                      <button
                        onClick={(e) => { e.stopPropagation(); toggleConfig(widget.id); }}
                        onMouseDown={(e) => e.stopPropagation()}
                        className={`text-[11px] w-7 h-7 flex items-center justify-center rounded transition-all active:scale-90 ${
                          configuringWidgets.has(widget.id)
                            ? "bg-blue-600 text-white"
                            : "text-neutral-500 hover:text-neutral-200 hover:bg-neutral-700/60"
                        }`}
                        title="Configure variables"
                      >
                        ⚙
                      </button>
                    )}

                    {/* Delete */}
                    <button
                      onClick={(e) => { e.stopPropagation(); setPendingDeleteId(widget.id); }}
                      onMouseDown={(e) => e.stopPropagation()}
                      className="w-7 h-7 flex items-center justify-center rounded text-[10px] font-medium transition-all duration-150 active:scale-90 text-neutral-500 hover:text-red-400 hover:bg-neutral-700/60"
                      title="Remove widget"
                    >
                      ✕
                    </button>
                  </div>

                  {/* --- Delete confirmation popup --- */}
                  {pendingDeleteId === widget.id && (
                    <div
                      className="absolute inset-0 z-20 bg-black/60 flex items-center justify-center rounded-lg"
                      onClick={(e) => { e.stopPropagation(); setPendingDeleteId(null); }}
                      onMouseDown={(e) => e.stopPropagation()}
                    >
                      <div
                        className="bg-neutral-800 border border-neutral-600 rounded-lg p-4 shadow-xl space-y-3 text-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <p className="text-sm text-neutral-200">Remove this widget?</p>
                        <div className="flex gap-2 justify-center">
                          <button
                            onClick={() => setPendingDeleteId(null)}
                            className="text-xs text-neutral-400 hover:text-neutral-200 px-3 py-1.5 rounded border border-neutral-600 transition-all duration-150 active:scale-95"
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() => { removeWidget(widget.id); setPendingDeleteId(null); }}
                            className="text-xs bg-red-600 hover:bg-red-500 text-white px-3 py-1.5 rounded transition-all duration-150 active:scale-95"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* --- Content --- */}
                  <div className="flex-1 min-h-0">
                    {isChart ? (
                      <ChartPanel
                        panelId={widget.id}
                        isConfiguring={configuringWidgets.has(widget.id)}
                        onToggleConfig={() => toggleConfig(widget.id)}
                        resetKey={resetCounters[widget.id] || 0}
                        onLiveStateChange={(live) => setLiveStates((prev) => ({ ...prev, [widget.id]: live }))}
                      />
                    ) : (
                      <TerminalWidget />
                    )}
                  </div>
                </div>
              );
            })}
          </ResponsiveGridLayout>
        </div>
      </div>

      {/* Save Data Dialog */}
      {showSaveDialog && <SaveDataDialog onClose={() => setShowSaveDialog(false)} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Toolbar button components
// ---------------------------------------------------------------------------

function ToolbarBtn({ onClick, children, title }: { onClick: () => void; children: React.ReactNode; title?: string }) {
  return (
    <button
      onClick={onClick}
      title={title}
      className="text-[11px] font-medium bg-neutral-800 hover:bg-neutral-700 active:bg-neutral-600 text-neutral-300 px-2.5 py-1 rounded border border-neutral-700/50 transition-all active:scale-95"
    >
      {children}
    </button>
  );
}

function ToolbarToggle({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`text-[11px] font-medium px-2.5 py-1 rounded border transition-all active:scale-95 ${
        active
          ? "bg-blue-600/90 text-white border-blue-500/50"
          : "bg-neutral-800 text-neutral-400 hover:text-neutral-200 border-neutral-700/50 hover:bg-neutral-700"
      }`}
    >
      {children}
    </button>
  );
}
