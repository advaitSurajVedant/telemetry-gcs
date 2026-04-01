"use client";

import React, { useCallback, useEffect, useRef } from "react";
import { useTelemetryStore } from "@/lib/stores";
import {
  createChart,
  LineSeries,
  CrosshairMode,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";

interface ChartWidgetProps {
  variableKeys: string[];
  seriesLabels: string[];
  width: number;
  height: number;
}

const SERIES_COLORS = [
  "#3b82f6", // blue
  "#ef4444", // red
  "#22c55e", // green
  "#f59e0b", // amber
  "#8b5cf6", // violet
  "#ec4899", // pink
  "#06b6d4", // cyan
  "#f97316", // orange
];

export default function ChartWidget({
  variableKeys,
  seriesLabels,
  width,
  height,
}: ChartWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Line">[]>([]);
  const variablesMap = useTelemetryStore((s) => s.variables);
  const getSeriesArrays = useTelemetryStore((s) => s.getSeriesArrays);
  const autoFollowRef = useRef(true);

  const chartW = Math.max(width - 4, 100);
  const chartH = Math.max(height - 8, 60);

  // Initialize chart
  useEffect(() => {
    if (!containerRef.current) return;

    // Clear container
    containerRef.current.innerHTML = "";

    const chart = createChart(containerRef.current, {
      width: chartW,
      height: chartH,
      layout: {
        background: { color: "#171717" },
        textColor: "#737373",
        fontSize: 10,
      },
      grid: {
        vertLines: { color: "#262626" },
        horzLines: { color: "#262626" },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: "rgba(99, 102, 241, 0.4)",
          width: 1,
          style: 2, // dashed
          labelBackgroundColor: "#3b82f6",
        },
        horzLine: {
          color: "rgba(99, 102, 241, 0.4)",
          width: 1,
          style: 2,
          labelBackgroundColor: "#3b82f6",
        },
      },
      timeScale: {
        borderColor: "#333",
        timeVisible: false,
        rightOffset: 5,
        minBarSpacing: 0.5,
      },
      rightPriceScale: {
        borderColor: "#333",
        scaleMargins: { top: 0.1, bottom: 0.1 },
      },
      handleScroll: { vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: true },
    });

    chartRef.current = chart;

    // Create a line series for each variable
    const newSeries: ISeriesApi<"Line">[] = [];
    for (let i = 0; i < variableKeys.length; i++) {
      const color = SERIES_COLORS[i % SERIES_COLORS.length];
      const s = chart.addSeries(LineSeries, {
        color,
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: true,
        crosshairMarkerVisible: true,
        crosshairMarkerRadius: 4,
        title: seriesLabels[i]?.includes("→")
          ? seriesLabels[i].split("→").pop()!.trim()
          : seriesLabels[i] ?? "",
      });
      newSeries.push(s);
    }
    seriesRef.current = newSeries;
    autoFollowRef.current = true;

    // Track when user scrolls to disable auto-follow
    chart.timeScale().subscribeVisibleLogicalRangeChange(() => {
      // Will be called on both user interaction and programmatic changes.
      // We disable auto-follow only on actual user scroll events via the
      // wheel/pointer handlers below.
    });

    return () => {
      chart.remove();
      chartRef.current = null;
      seriesRef.current = [];
    };
  }, [chartW, chartH, variableKeys.length, seriesLabels.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Update data on every store change
  useEffect(() => {
    const chart = chartRef.current;
    const allSeries = seriesRef.current;
    if (!chart || allSeries.length !== variableKeys.length) return;

    for (let i = 0; i < variableKeys.length; i++) {
      const arrays = getSeriesArrays(variableKeys[i]);
      if (!arrays) continue;
      const [timestamps, values] = arrays;
      const data: { time: UTCTimestamp; value: number }[] = new Array(timestamps.length);
      for (let j = 0; j < timestamps.length; j++) {
        data[j] = { time: timestamps[j] as UTCTimestamp, value: values[j] };
      }
      allSeries[i].setData(data);
    }

    if (autoFollowRef.current) {
      chart.timeScale().scrollToRealTime();
    }
  }, [variablesMap, variableKeys, getSeriesArrays]);

  // Resize
  useEffect(() => {
    chartRef.current?.resize(chartW, chartH);
  }, [chartW, chartH]);

  // Track user interaction to disable auto-follow
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const disableAutoFollow = () => { autoFollowRef.current = false; };
    el.addEventListener("mousedown", disableAutoFollow);
    el.addEventListener("wheel", disableAutoFollow);
    return () => {
      el.removeEventListener("mousedown", disableAutoFollow);
      el.removeEventListener("wheel", disableAutoFollow);
    };
  }, []);

  const handleResetZoom = useCallback(() => {
    autoFollowRef.current = true;
    chartRef.current?.timeScale().fitContent();
  }, []);

  return (
    <div className="h-full w-full overflow-hidden bg-neutral-900 rounded-b-lg border border-neutral-700 border-t-0 relative">
      {/* Chart canvas */}
      <div
        ref={containerRef}
        className="h-full w-full"
        onDoubleClick={handleResetZoom}
      />
      {/* Floating reset button */}
      <button
        onClick={handleResetZoom}
        className="absolute bottom-2 right-2 z-10 text-[10px] text-blue-400 hover:text-blue-300 active:scale-95 transition-all px-1.5 py-0.5 rounded bg-neutral-800/80 hover:bg-neutral-700/80 border border-neutral-700"
        title="Reset zoom & re-enable auto-follow"
      >
        Reset
      </button>
    </div>
  );
}
