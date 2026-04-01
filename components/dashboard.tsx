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
import ActionCommandPanel from "@/components/action-command-panel";
import ComputedVariablePanel from "@/components/computed-variable-panel";
import ChartPanel from "@/components/chart-panel";
import TerminalWidget from "@/components/terminal-widget";
import { useSchemaStore, useActionStore, useComputedStore, useSessionStore } from "@/lib/stores";
import type { SessionSummary } from "@/lib/stores";
import { exportTelemetryCSV } from "@/lib/csv-export";
import SaveDataDialog from "@/components/save-data-dialog";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface WidgetConfig {
  id: string;
  type: "chart" | "terminal";
  /** User-editable display name */
  name?: string;
  /** Session mode only: which session this chart is bound to */
  sessionId?: string;
}

type SidebarTab = "schemas" | "commands" | "functions" | "sessions" | null;

const DEFAULT_LIVE_WIDGETS: WidgetConfig[] = [
  { id: "live-chart-1", type: "chart" },
  { id: "live-terminal-1", type: "terminal" },
];

const DEFAULT_LIVE_LAYOUTS: Layouts = {
  lg: [
    { i: "live-chart-1", x: 0, y: 0, w: 8, h: 6, minW: 3, minH: 3 },
    { i: "live-terminal-1", x: 8, y: 0, w: 4, h: 6, minW: 3, minH: 3 },
  ],
};

const DEFAULT_SESSION_WIDGETS: WidgetConfig[] = [
  { id: "session-chart-1", type: "chart" },
];

const DEFAULT_SESSION_LAYOUTS: Layouts = {
  lg: [
    { i: "session-chart-1", x: 0, y: 0, w: 8, h: 6, minW: 3, minH: 3 },
  ],
};

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export default function Dashboard() {
  const loadSchemas = useSchemaStore((s) => s.loadFromStorage);
  const loadActions = useActionStore((s) => s.loadFromStorage);
  const loadComputed = useComputedStore((s) => s.loadFromStorage);
  const mode = useSessionStore((s) => s.mode);
  const setMode = useSessionStore((s) => s.setMode);
  const sessions = useSessionStore((s) => s.sessions);
  const fetchSessions = useSessionStore((s) => s.fetchSessions);
  const loadSession = useSessionStore((s) => s.loadSession);
  const loadedSessions = useSessionStore((s) => s.loadedSessions);
  const loadingIds = useSessionStore((s) => s.loadingIds);
  const { containerRef, width: gridWidth } = useContainerWidth();

  // --- Live mode state ---
  const [liveWidgets, setLiveWidgets] = useState<WidgetConfig[]>(DEFAULT_LIVE_WIDGETS);
  const [liveLayouts, setLiveLayouts] = useState<Layouts>(DEFAULT_LIVE_LAYOUTS);
  const [liveNextId, setLiveNextId] = useState(2);

  // --- Session mode state ---
  const [sessionWidgets, setSessionWidgets] = useState<WidgetConfig[]>(DEFAULT_SESSION_WIDGETS);
  const [sessionLayouts, setSessionLayouts] = useState<Layouts>(DEFAULT_SESSION_LAYOUTS);
  const [sessionNextId, setSessionNextId] = useState(2);

  // --- Shared UI state ---
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>(null);
  const [configuringWidgets, setConfiguringWidgets] = useState<Set<string>>(new Set());
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [liveStates, setLiveStates] = useState<Record<string, boolean>>({});
  const [resetCounters, setResetCounters] = useState<Record<string, number>>({});
  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  /** Selected variable keys per widget id — persists across mode switches */
  const [widgetSelectedKeys, setWidgetSelectedKeys] = useState<Record<string, string[]>>({});

  // Active widget/layout derived from mode
  const widgets = mode === "live" ? liveWidgets : sessionWidgets;
  const setWidgets = mode === "live" ? setLiveWidgets : setSessionWidgets;
  const layouts = mode === "live" ? liveLayouts : sessionLayouts;
  const setLayouts = mode === "live" ? setLiveLayouts : setSessionLayouts;

  useEffect(() => { loadSchemas(); loadActions(); loadComputed(); }, [loadSchemas, loadActions, loadComputed]);

  // Fetch sessions list when switching to session mode
  useEffect(() => {
    if (mode === "session") fetchSessions();
  }, [mode, fetchSessions]);

  // Close schemas/commands sidebar tabs when switching to session mode
  useEffect(() => {
    if (mode === "session" && (sidebarTab === "schemas" || sidebarTab === "commands")) {
      setSidebarTab(null);
    }
  }, [mode, sidebarTab]);

  const onLayoutChange = useCallback(
    (_currentLayout: Layout[], allLayouts: Layouts) => {
      setLayouts(allLayouts);
    },
    [setLayouts]
  );

  const addChart = () => {
    const prefix = mode === "live" ? "live" : "session";
    const nextId = mode === "live" ? liveNextId : sessionNextId;
    const setNextId = mode === "live" ? setLiveNextId : setSessionNextId;
    const id = `${prefix}-chart-${nextId}`;
    setNextId((n: number) => n + 1);
    setWidgets((prev: WidgetConfig[]) => [...prev, { id, type: "chart" }]);
    setLayouts((prev: Layouts) => ({
      ...prev,
      lg: [...(prev.lg || []), { i: id, x: 0, y: Infinity, w: 6, h: 6, minW: 3, minH: 3 }],
    }));
  };

  const addTerminal = () => {
    const id = `live-terminal-${liveNextId}`;
    setLiveNextId((n) => n + 1);
    setLiveWidgets((prev) => [...prev, { id, type: "terminal" }]);
    setLiveLayouts((prev) => ({
      ...prev,
      lg: [...(prev.lg || []), { i: id, x: 0, y: Infinity, w: 4, h: 6, minW: 3, minH: 3 }],
    }));
  };

  const removeWidget = (id: string) => {
    setWidgets((prev: WidgetConfig[]) => prev.filter((w) => w.id !== id));
    setLayouts((prev: Layouts) => {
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

  const renameWidget = (id: string, name: string) => {
    setWidgets((prev: WidgetConfig[]) =>
      prev.map((w) => (w.id === id ? { ...w, name: name.trim() || undefined } : w))
    );
    setEditingNameId(null);
  };

  /** Assign a session to a session-mode chart */
  const setWidgetSession = (widgetId: string, sessionId: string) => {
    setSessionWidgets((prev) =>
      prev.map((w) => (w.id === widgetId ? { ...w, sessionId } : w))
    );
    // Ensure session data is loaded
    loadSession(sessionId);
  };

  return (
    <div className="flex flex-col h-screen bg-neutral-950 text-neutral-100">
      <ConnectionBar />

      {/* Toolbar */}
      <div className="flex items-center gap-1.5 px-3 py-1.5 bg-neutral-900/80 border-b border-neutral-800/60">
        {/* Widget add buttons */}
        <div className="flex items-center gap-1.5 mr-3">
          <ToolbarBtn onClick={addChart}>+ Chart</ToolbarBtn>
          {mode === "live" && <ToolbarBtn onClick={addTerminal}>+ Terminal</ToolbarBtn>}
        </div>

        <div className="w-px h-5 bg-neutral-700/40" />

        {/* Sidebar tab toggles */}
        <div className="flex items-center gap-1 mx-2">
          {mode === "live" && (
            <>
              <ToolbarToggle active={sidebarTab === "schemas"} onClick={() => toggleSidebar("schemas")}>
                Schemas
              </ToolbarToggle>
              <ToolbarToggle active={sidebarTab === "commands"} onClick={() => toggleSidebar("commands")}>
                Commands
              </ToolbarToggle>
            </>
          )}
          <ToolbarToggle active={sidebarTab === "functions"} onClick={() => toggleSidebar("functions")}>
            Functions
          </ToolbarToggle>
          {mode === "session" && (
            <ToolbarToggle active={sidebarTab === "sessions"} onClick={() => toggleSidebar("sessions")}>
              Sessions
            </ToolbarToggle>
          )}
        </div>

        <div className="w-px h-5 bg-neutral-700/40" />

        {/* Export & Save */}
        {mode === "live" && (
          <>
            <ToolbarBtn onClick={exportTelemetryCSV} title="Export all telemetry data to CSV">
              Export CSV
            </ToolbarBtn>
            <ToolbarBtn onClick={() => setShowSaveDialog(true)} title="Save telemetry session to database">
              Save Data
            </ToolbarBtn>
          </>
        )}

        {/* Spacer pushes mode slider to the right */}
        <div className="flex-1" />

        {/* Mode Slider — right-aligned */}
        <div className="flex items-center gap-2">
          <span className={`text-[11px] font-medium transition-colors ${mode === "live" ? "text-green-400" : "text-neutral-500"}`}>
            Live
          </span>
          <button
            onClick={() => setMode(mode === "live" ? "session" : "live")}
            className="relative w-10 h-5 rounded-full transition-colors duration-200 focus:outline-none"
            style={{ backgroundColor: mode === "session" ? "#7c3aed" : "#374151" }}
          >
            <span
              className="absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform duration-200"
              style={{ transform: mode === "session" ? "translateX(20px)" : "translateX(0)" }}
            />
          </button>
          <span className={`text-[11px] font-medium transition-colors ${mode === "session" ? "text-purple-400" : "text-neutral-500"}`}>
            Sessions
          </span>
        </div>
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
              {sidebarTab === "sessions" && (
                <SessionPicker
                  sessions={sessions}
                  loadingIds={loadingIds}
                  loadedSessions={loadedSessions}
                  onRefresh={fetchSessions}
                />
              )}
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
              const displayName = widget.name || (isChart ? "Chart" : "Terminal");
              const boundSession = widget.sessionId ? loadedSessions[widget.sessionId] : undefined;

              return (
                <div key={widget.id} className="widget-card relative flex flex-col h-full rounded-lg border border-neutral-700/50 bg-neutral-900 shadow-lg shadow-black/20 overflow-hidden">
                  {/* --- Header --- */}
                  <div className="drag-handle flex items-center h-9 px-3 bg-neutral-800/90 cursor-move select-none shrink-0 gap-2 border-b border-neutral-700/40">
                    {/* Drag icon */}
                    <span className="text-neutral-600 text-xs select-none">⠿</span>

                    {/* Editable name — sized to content, not full width */}
                    {editingNameId === widget.id ? (
                      <EditableName
                        initial={displayName}
                        onCommit={(name) => renameWidget(widget.id, name)}
                        onCancel={() => setEditingNameId(null)}
                      />
                    ) : (
                      <span
                        className="text-[11px] font-medium text-neutral-400 truncate max-w-[40%] shrink-0 cursor-text"
                        onDoubleClick={(e) => { e.stopPropagation(); setEditingNameId(widget.id); }}
                        onMouseDown={(e) => e.stopPropagation()}
                        title="Double-click to rename"
                      >
                        {displayName}
                      </span>
                    )}
                    {/* Spacer — draggable area */}
                    <span className="flex-1 min-w-0" />

                    {/* Session selector for session-mode charts */}
                    {isChart && mode === "session" && (
                      <select
                        value={widget.sessionId || ""}
                        onChange={(e) => { e.stopPropagation(); setWidgetSession(widget.id, e.target.value); }}
                        onMouseDown={(e) => e.stopPropagation()}
                        className="text-[10px] bg-neutral-700 border border-neutral-600 rounded px-1 py-0.5 text-neutral-300 max-w-[140px] truncate focus:outline-none focus:border-purple-500"
                      >
                        <option value="">Select session…</option>
                        {sessions.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    )}

                    {/* Session loading indicator (small spinner) */}
                    {isChart && mode === "session" && widget.sessionId && loadingIds.has(widget.sessionId) && (
                      <span className="text-[10px] text-purple-400 animate-pulse">⏳</span>
                    )}

                    {/* Session badge */}
                    {isChart && mode === "session" && boundSession && (
                      <span className="text-[10px] text-purple-400/70 truncate max-w-[100px]">
                        {boundSession.name}
                      </span>
                    )}

                    {/* Chart: Go Live button */}
                    {isChart && !isLive && mode === "live" && (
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
                        mode={mode}
                        sessionId={widget.sessionId}
                        selectedKeys={widgetSelectedKeys[widget.id] || []}
                        onSelectedKeysChange={(keys) => setWidgetSelectedKeys((prev) => ({ ...prev, [widget.id]: keys }))}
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
// Editable name inline input
// ---------------------------------------------------------------------------

function EditableName({
  initial,
  onCommit,
  onCancel,
}: {
  initial: string;
  onCommit: (name: string) => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(initial);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  return (
    <input
      ref={ref}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") onCommit(value);
        if (e.key === "Escape") onCancel();
      }}
      onBlur={() => onCommit(value)}
      onMouseDown={(e) => e.stopPropagation()}
      size={Math.max(value.length, 6)}
      className="w-auto max-w-[60%] text-[11px] font-medium bg-neutral-900 border border-blue-500 rounded px-1.5 py-0.5 text-neutral-200 focus:outline-none"
    />
  );
}

// ---------------------------------------------------------------------------
// Session picker panel
// ---------------------------------------------------------------------------

function SessionPicker({
  sessions,
  loadingIds,
  loadedSessions,
  onRefresh,
}: {
  sessions: SessionSummary[];
  loadingIds: Set<string>;
  loadedSessions: Record<string, unknown>;
  onRefresh: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-neutral-200">Saved Sessions</h3>
        <button
          onClick={onRefresh}
          className="text-[11px] bg-neutral-800 hover:bg-neutral-700 text-neutral-400 px-2.5 py-1 rounded border border-neutral-700/50 transition-all duration-150 active:scale-95"
        >
          Refresh
        </button>
      </div>

      <p className="text-[11px] text-neutral-500">
        Use the dropdown in each chart header to link it to a session.
        Different charts can show different sessions simultaneously.
      </p>

      {sessions.length === 0 && (
        <p className="text-xs text-neutral-500 italic">
          No saved sessions. Record telemetry in live mode, then use Save Data.
        </p>
      )}

      {sessions.map((s) => {
        const isLoaded = !!loadedSessions[s.id];
        const isLoading = loadingIds.has(s.id);
        return (
          <div
            key={s.id}
            className={`text-left w-full rounded-lg border p-3 ${
              isLoaded
                ? "bg-purple-600/10 border-purple-600/30"
                : "bg-neutral-800/50 border-neutral-700/50"
            }`}
          >
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-neutral-200 flex-1 truncate">{s.name}</span>
              {isLoading && <span className="text-[10px] text-purple-400 animate-pulse shrink-0">loading…</span>}
              {isLoaded && <span className="text-[10px] text-green-400 shrink-0">✓ loaded</span>}
            </div>
            {s.description && (
              <div className="text-[11px] text-neutral-500 mt-0.5 line-clamp-2">{s.description}</div>
            )}
            <div className="text-[10px] text-neutral-600 mt-1">
              {new Date(s.savedAt).toLocaleString()}
            </div>
          </div>
        );
      })}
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
