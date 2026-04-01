"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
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
import ChartPanel from "@/components/chart-panel";
import TerminalWidget from "@/components/terminal-widget";
import { useSchemaStore } from "@/lib/stores";

interface WidgetConfig {
  id: string;
  type: "chart" | "terminal";
}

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

// Track sizes of each widget for passing to children
interface WidgetSizes {
  [id: string]: { width: number; height: number };
}

const HEADER_HEIGHT = 28;

export default function Dashboard() {
  const loadFromStorage = useSchemaStore((s) => s.loadFromStorage);
  const { containerRef, width: gridWidth } = useContainerWidth();
  const [widgets, setWidgets] = useState<WidgetConfig[]>(DEFAULT_WIDGETS);
  const [layouts, setLayouts] = useState<Layouts>(DEFAULT_LAYOUTS);
  const [widgetSizes, setWidgetSizes] = useState<WidgetSizes>({});
  const [showSchemaPanel, setShowSchemaPanel] = useState(false);
  const [nextId, setNextId] = useState(2);
  const [configuringWidgets, setConfiguringWidgets] = useState<Set<string>>(new Set());
  const [armedDeleteId, setArmedDeleteId] = useState<string | null>(null);
  const armedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Auto-disarm delete after 2s
  useEffect(() => {
    if (!armedDeleteId) return;
    armedTimerRef.current = setTimeout(() => setArmedDeleteId(null), 2000);
    return () => {
      if (armedTimerRef.current) clearTimeout(armedTimerRef.current);
    };
  }, [armedDeleteId]);

  // Load schemas from localStorage on mount
  useEffect(() => {
    loadFromStorage();
  }, [loadFromStorage]);

  // Calculate sizes from layout on change
  const onLayoutChange = useCallback(
    (currentLayout: Layout[], allLayouts: Layouts) => {
      setLayouts(allLayouts);

      const colWidth = gridWidth / 12;
      const rowHeight = 60;

      const sizes: WidgetSizes = {};
      for (const item of currentLayout) {
        sizes[item.i] = {
          width: Math.round(item.w * colWidth),
          height: Math.round(item.h * rowHeight),
        };
      }
      setWidgetSizes(sizes);
    },
    [gridWidth]
  );

  const addChart = () => {
    const id = `chart-${nextId}`;
    setNextId((n) => n + 1);
    setWidgets((prev) => [...prev, { id, type: "chart" }]);
    setLayouts((prev) => ({
      ...prev,
      lg: [
        ...(prev.lg || []),
        { i: id, x: 0, y: Infinity, w: 6, h: 6, minW: 3, minH: 3 },
      ],
    }));
  };

  const addTerminal = () => {
    const id = `terminal-${nextId}`;
    setNextId((n) => n + 1);
    setWidgets((prev) => [...prev, { id, type: "terminal" }]);
    setLayouts((prev) => ({
      ...prev,
      lg: [
        ...(prev.lg || []),
        { i: id, x: 0, y: Infinity, w: 4, h: 6, minW: 3, minH: 3 },
      ],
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

  const handleDeleteClick = (id: string) => {
    if (armedDeleteId === id) {
      removeWidget(id);
      setArmedDeleteId(null);
    } else {
      setArmedDeleteId(id);
    }
  };

  const toggleConfig = (id: string) => {
    setConfiguringWidgets((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="flex flex-col h-screen bg-neutral-950 text-neutral-100">
      <ConnectionBar />

      {/* Toolbar */}
      <div className="flex items-center gap-2 px-4 py-2 bg-neutral-900/50 border-b border-neutral-800">
        <span className="text-xs text-neutral-500 font-semibold uppercase tracking-wider">
          Widgets:
        </span>
        <button
          onClick={addChart}
          className="text-xs bg-neutral-700 hover:bg-neutral-600 active:bg-neutral-500 active:scale-95 text-neutral-200 px-2.5 py-1 rounded font-medium transition-all duration-100"
        >
          + Chart
        </button>
        <button
          onClick={addTerminal}
          className="text-xs bg-neutral-700 hover:bg-neutral-600 active:bg-neutral-500 active:scale-95 text-neutral-200 px-2.5 py-1 rounded font-medium transition-all duration-100"
        >
          + Terminal
        </button>
        <div className="ml-auto">
          <button
            onClick={() => setShowSchemaPanel(!showSchemaPanel)}
            className={`text-xs px-3 py-1 rounded font-medium transition-all duration-100 active:scale-95 ${
              showSchemaPanel
                ? "bg-blue-600 text-white hover:bg-blue-500 active:bg-blue-700"
                : "bg-neutral-700 text-neutral-200 hover:bg-neutral-600 active:bg-neutral-500"
            }`}
          >
            {showSchemaPanel ? "Hide Schemas" : "Schemas"}
          </button>
        </div>
      </div>

      {/* Main area */}
      <div className="flex flex-1 overflow-hidden">
        {/* Schema sidebar */}
        {showSchemaPanel && (
          <div className="w-80 shrink-0 bg-neutral-900 border-r border-neutral-700 p-4 overflow-y-auto">
            <SchemaManager />
          </div>
        )}

        {/* Grid area */}
        <div ref={containerRef} className="flex-1 overflow-auto p-2">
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
              const isArmed = armedDeleteId === widget.id;
              return (
                <div key={widget.id} className="flex flex-col h-full">
                  {/* Unified header: drag-handle + close + title + config */}
                  <div className="drag-handle flex items-center h-7 px-1 bg-neutral-800 border-b border-neutral-700 rounded-t-lg cursor-move select-none shrink-0 gap-1">
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDeleteClick(widget.id); }}
                      onMouseDown={(e) => e.stopPropagation()}
                      className={`flex items-center justify-center rounded text-[10px] font-medium transition-all duration-150 active:scale-90 ${
                        isArmed
                          ? "bg-red-600 text-white px-1.5 py-0.5 border border-red-500"
                          : "w-5 h-5 bg-neutral-700 hover:bg-red-600 text-neutral-400 hover:text-white border border-neutral-600 hover:border-red-500"
                      }`}
                      title={isArmed ? "Click again to confirm" : "Remove widget"}
                    >
                      {isArmed ? "Delete?" : "✕"}
                    </button>
                    <span className="flex-1 text-[10px] text-neutral-500 truncate px-1">
                      ⠿ {widget.type === "chart" ? "Chart" : "Terminal"}
                    </span>
                    {widget.type === "chart" && (
                      <button
                        onClick={(e) => { e.stopPropagation(); toggleConfig(widget.id); }}
                        onMouseDown={(e) => e.stopPropagation()}
                        className={`text-[10px] px-1.5 py-0.5 rounded font-medium transition-all duration-100 active:scale-95 ${
                          configuringWidgets.has(widget.id)
                            ? "bg-blue-600 text-white border border-blue-500"
                            : "bg-neutral-700 text-neutral-400 hover:text-neutral-200 border border-neutral-600 hover:bg-neutral-600"
                        }`}
                        title="Configure variables"
                      >
                        ⚙
                      </button>
                    )}
                  </div>
                  {/* Widget content */}
                  <div className="flex-1 min-h-0">
                    {widget.type === "chart" ? (
                      <ChartPanel
                        panelId={widget.id}
                        width={widgetSizes[widget.id]?.width ?? 400}
                        height={(widgetSizes[widget.id]?.height ?? 300) - HEADER_HEIGHT}
                        isConfiguring={configuringWidgets.has(widget.id)}
                        onToggleConfig={() => toggleConfig(widget.id)}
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
    </div>
  );
}
