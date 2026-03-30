"use client";

import React, { useCallback, useEffect, useRef } from "react";
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";
import { useTelemetryStore } from "@/lib/stores";

interface ChartWidgetProps {
  /** Variable keys to plot, e.g. ["1.roll", "1.pitch", "1.yaw"] */
  variableKeys: string[];
  /** Labels for each series (same order as variableKeys). */
  seriesLabels: string[];
  /** Chart title. */
  title: string;
  /** Container width in pixels. */
  width: number;
  /** Container height in pixels. */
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
  title,
  width,
  height,
}: ChartWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const plotRef = useRef<uPlot | null>(null);
  const variablesMap = useTelemetryStore((s) => s.variables);
  const getSeriesArrays = useTelemetryStore((s) => s.getSeriesArrays);

  // Build uPlot options
  const buildOptions = useCallback((): uPlot.Options => {
    const series: uPlot.Series[] = [
      { label: "Time" }, // x-axis
      ...seriesLabels.map((label, i) => ({
        label,
        stroke: SERIES_COLORS[i % SERIES_COLORS.length],
        width: 1.5,
      })),
    ];

    return {
      width: Math.max(width - 16, 100),
      height: Math.max(height - 48, 80),
      title,
      series,
      scales: {
        x: { time: false },
      },
      axes: [
        { label: "Time (s)" },
        { label: "Value" },
      ],
    };
  }, [width, height, title, seriesLabels]);

  // Build uPlot data array
  const buildData = useCallback((): uPlot.AlignedData => {
    if (variableKeys.length === 0) {
      return [new Float64Array(0)] as unknown as uPlot.AlignedData;
    }

    // Use the first variable's timestamps as the shared x-axis
    const firstSeries = getSeriesArrays(variableKeys[0]);
    if (!firstSeries || firstSeries[0].length === 0) {
      const empty = new Array(variableKeys.length + 1).fill(new Float64Array(0));
      return empty as uPlot.AlignedData;
    }

    const [timestamps] = firstSeries;
    const data: (number[] | Float64Array)[] = [timestamps];

    for (const key of variableKeys) {
      const series = getSeriesArrays(key);
      if (series) {
        data.push(series[1]);
      } else {
        data.push(new Array(timestamps.length).fill(0));
      }
    }

    return data as uPlot.AlignedData;
  }, [variableKeys, getSeriesArrays]);

  // Initialize and update plot
  useEffect(() => {
    if (!containerRef.current) return;

    // Destroy existing plot if options would change
    if (plotRef.current) {
      plotRef.current.destroy();
      plotRef.current = null;
    }

    const opts = buildOptions();
    const data = buildData();
    plotRef.current = new uPlot(opts, data, containerRef.current);

    return () => {
      plotRef.current?.destroy();
      plotRef.current = null;
    };
  }, [buildOptions, buildData, width, height, title, seriesLabels.length]);

  // Update data on every store change (high frequency)
  useEffect(() => {
    if (!plotRef.current) return;
    const data = buildData();
    plotRef.current.setData(data);
  }, [variablesMap, buildData]);

  // Resize
  useEffect(() => {
    if (!plotRef.current) return;
    plotRef.current.setSize({
      width: Math.max(width - 16, 100),
      height: Math.max(height - 48, 80),
    });
  }, [width, height]);

  return (
    <div className="h-full w-full overflow-hidden bg-neutral-900 rounded-lg border border-neutral-700 p-2">
      <div ref={containerRef} />
    </div>
  );
}
