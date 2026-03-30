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

export default function Dashboard() {
  const loadFromStorage = useSchemaStore((s) => s.loadFromStorage);
  const { containerRef, width: gridWidth } = useContainerWidth();
  const [widgets, setWidgets] = useState<WidgetConfig[]>(DEFAULT_WIDGETS);
  const [layouts, setLayouts] = useState<Layouts>(DEFAULT_LAYOUTS);
  const [widgetSizes, setWidgetSizes] = useState<WidgetSizes>({});
  const [showSchemaPanel, setShowSchemaPanel] = useState(false);
  const [nextId, setNextId] = useState(2);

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
          className="text-xs bg-neutral-700 hover:bg-neutral-600 text-neutral-200 px-2 py-0.5 rounded"
        >
          + Chart
        </button>
        <button
          onClick={addTerminal}
          className="text-xs bg-neutral-700 hover:bg-neutral-600 text-neutral-200 px-2 py-0.5 rounded"
        >
          + Terminal
        </button>
        <div className="ml-auto">
          <button
            onClick={() => setShowSchemaPanel(!showSchemaPanel)}
            className={`text-xs px-3 py-1 rounded ${
              showSchemaPanel
                ? "bg-blue-600 text-white"
                : "bg-neutral-700 text-neutral-200 hover:bg-neutral-600"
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
            {widgets.map((widget) => (
              <div key={widget.id} className="relative group">
                {/* Drag handle + remove button */}
                <div className="drag-handle absolute top-0 left-0 right-0 h-6 cursor-move z-10 flex items-center justify-between px-2 bg-neutral-800/80 rounded-t-lg opacity-0 group-hover:opacity-100 transition-opacity">
                  <span className="text-[10px] text-neutral-500">
                    ⠿ {widget.id}
                  </span>
                  <button
                    onClick={() => removeWidget(widget.id)}
                    className="text-[10px] text-red-400 hover:text-red-300"
                  >
                    ✕
                  </button>
                </div>
                {widget.type === "chart" ? (
                  <ChartPanel
                    panelId={widget.id}
                    width={widgetSizes[widget.id]?.width ?? 400}
                    height={widgetSizes[widget.id]?.height ?? 300}
                  />
                ) : (
                  <TerminalWidget />
                )}
              </div>
            ))}
          </ResponsiveGridLayout>
        </div>
      </div>
    </div>
  );
}
