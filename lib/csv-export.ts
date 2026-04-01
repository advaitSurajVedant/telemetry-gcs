/**
 * CSV export utility for telemetry data.
 * Exports all stored variable data as a downloadable CSV file.
 */

import { useTelemetryStore, useSchemaStore } from "./stores";

export function exportTelemetryCSV(): void {
  const { variables } = useTelemetryStore.getState();
  const { schemas } = useSchemaStore.getState();

  if (variables.size === 0) {
    alert("No telemetry data to export.");
    return;
  }

  // Build a lookup for friendly names
  const labelMap = new Map<string, string>();
  for (const schema of schemas) {
    for (const field of schema.fields) {
      labelMap.set(`${schema.commandId}.${field.key}`, `${schema.label}.${field.key}`);
    }
  }

  // Collect all variable keys
  const keys = Array.from(variables.keys()).sort();

  // Build merged timeline: collect all unique timestamps across all variables
  const allTimestamps = new Set<number>();
  const seriesMap = new Map<string, Map<number, number>>();

  for (const key of keys) {
    const series = useTelemetryStore.getState().getSeriesArrays(key);
    if (!series) continue;
    const [timestamps, values] = series;
    const tsToVal = new Map<number, number>();
    for (let i = 0; i < timestamps.length; i++) {
      const t = Math.round(timestamps[i] * 1000) / 1000; // round to ms
      allTimestamps.add(t);
      tsToVal.set(t, values[i]);
    }
    seriesMap.set(key, tsToVal);
  }

  const sortedTimestamps = Array.from(allTimestamps).sort((a, b) => a - b);

  // Build CSV content
  const header = ["timestamp_s", ...keys.map(k => labelMap.get(k) || k)];
  const rows: string[] = [header.join(",")];

  // Forward-fill: track last known value per variable
  const lastKnown = new Map<string, number>();

  for (const t of sortedTimestamps) {
    const row: string[] = [t.toFixed(3)];
    for (const key of keys) {
      const tsToVal = seriesMap.get(key);
      if (tsToVal?.has(t)) {
        const val = tsToVal.get(t)!;
        lastKnown.set(key, val);
        row.push(val.toString());
      } else if (lastKnown.has(key)) {
        row.push(lastKnown.get(key)!.toString());
      } else {
        row.push("");
      }
    }
    rows.push(row.join(","));
  }

  const csvContent = rows.join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `telemetry_${new Date().toISOString().replace(/[:.]/g, "-")}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
