"use client";

import React, { useEffect, useRef, useCallback } from "react";
import { useTelemetryStore } from "@/lib/stores";

interface ChartWidgetProps {
  variableKeys: string[];
  seriesLabels: string[];
  resetKey?: number;
  onLiveStateChange?: (isLive: boolean) => void;
  /** Optional custom data source — defaults to live telemetry store */
  getSeriesArraysFn?: (key: string) => [number[], number[]] | null;
}

const SERIES_COLORS = [
  "#3b82f6", "#ef4444", "#22c55e", "#f59e0b",
  "#8b5cf6", "#ec4899", "#06b6d4", "#f97316",
];

const PAD = { top: 10, right: 12, bottom: 28, left: 56 };

function niceStep(range: number, maxTicks: number): number {
  if (range <= 0 || maxTicks <= 0) return 1;
  const rough = range / maxTicks;
  const exp = Math.floor(Math.log10(rough));
  const frac = rough / 10 ** exp;
  const nice = frac <= 1.5 ? 1 : frac <= 3.5 ? 2 : frac <= 7.5 ? 5 : 10;
  return nice * 10 ** exp;
}

export default function ChartWidget({
  variableKeys,
  seriesLabels,
  resetKey,
  onLiveStateChange,
  getSeriesArraysFn,
}: ChartWidgetProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const keysRef = useRef(variableKeys);
  keysRef.current = variableKeys;
  const labelsRef = useRef(seriesLabels);
  labelsRef.current = seriesLabels;
  const getSeriesFnRef = useRef(getSeriesArraysFn);
  getSeriesFnRef.current = getSeriesArraysFn;
  const sizeRef = useRef({ w: 300, h: 150 });

  const viewRef = useRef({
    timeWindow: 30,
    autoFollow: true,
    autoScale: true,
    yMin: -1,
    yMax: 1,
    offsetTime: 0,
    mouseX: -1,
    mouseY: -1,
  });

  const onLiveRef = useRef(onLiveStateChange);
  onLiveRef.current = onLiveStateChange;

  const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;

  // Watch resetKey — reset view when parent sends a new key
  useEffect(() => {
    if (resetKey === undefined) return;
    viewRef.current.autoFollow = true;
    viewRef.current.autoScale = true;
    viewRef.current.timeWindow = 30;
  }, [resetKey]);

  // ResizeObserver: track container size and resize canvas to fill
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        const w = Math.max(Math.round(width), 60);
        const h = Math.max(Math.round(height), 40);
        sizeRef.current = { w, h };
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        canvas.style.width = w + "px";
        canvas.style.height = h + "px";
      }
    });
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [dpr]);

  // Animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let rafId: number;

    const draw = () => {
      rafId = requestAnimationFrame(draw);
      const keys = keysRef.current;
      const labels = labelsRef.current;
      const view = viewRef.current;
      const { w: cw, h: ch } = sizeRef.current;
      const getSeriesArrays = getSeriesFnRef.current ?? useTelemetryStore.getState().getSeriesArrays;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, ch);

      const pL = PAD.left, pT = PAD.top;
      const pR = cw - PAD.right, pB = ch - PAD.bottom;
      const pW = pR - pL, pH = pB - pT;
      if (pW <= 0 || pH <= 0) return;

      const allData = keys.map((k) => getSeriesArrays(k));

      let tMax = 0;
      for (const d of allData) {
        if (!d || d[0].length === 0) continue;
        const last = d[0][d[0].length - 1];
        if (last > tMax) tMax = last;
      }

      let tMin: number, tEnd: number;
      if (view.autoFollow) {
        tEnd = tMax || performance.now() / 1000;
        tMin = tEnd - view.timeWindow;
      } else {
        tEnd = view.offsetTime;
        tMin = tEnd - view.timeWindow;
      }

      if (view.autoScale) {
        let yLo = Infinity, yHi = -Infinity;
        for (const d of allData) {
          if (!d) continue;
          const [ts, vs] = d;
          for (let i = 0; i < ts.length; i++) {
            if (ts[i] >= tMin && ts[i] <= tEnd) {
              if (vs[i] < yLo) yLo = vs[i];
              if (vs[i] > yHi) yHi = vs[i];
            }
          }
        }
        if (yLo === Infinity) { yLo = -1; yHi = 1; }
        const pad = (yHi - yLo) * 0.1 || 0.5;
        view.yMin = yLo - pad;
        view.yMax = yHi + pad;
      }
      const { yMin, yMax } = view;
      const tToX = (t: number) => pL + ((t - tMin) / (tEnd - tMin)) * pW;
      const vToY = (v: number) => pB - ((v - yMin) / (yMax - yMin)) * pH;

      // Background
      ctx.fillStyle = "#171717";
      ctx.fillRect(0, 0, cw, ch);

      // Grid
      ctx.strokeStyle = "#262626";
      ctx.lineWidth = 1;
      const yStep = niceStep(yMax - yMin, Math.floor(pH / 40));
      const yStart = Math.ceil(yMin / yStep) * yStep;
      ctx.font = "10px system-ui,sans-serif";
      ctx.fillStyle = "#525252";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      const yDec = yStep < 0.01 ? 3 : yStep < 1 ? 2 : yStep < 10 ? 1 : 0;
      for (let v = yStart; v <= yMax; v += yStep) {
        const y = Math.round(vToY(v)) + 0.5;
        if (y < pT || y > pB) continue;
        ctx.beginPath(); ctx.moveTo(pL, y); ctx.lineTo(pR, y); ctx.stroke();
        ctx.fillText(v.toFixed(yDec), pL - 4, y);
      }
      const tStep = niceStep(tEnd - tMin, Math.floor(pW / 80));
      const tStart = Math.ceil(tMin / tStep) * tStep;
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      const tDec = tStep < 1 ? 1 : 0;
      for (let t = tStart; t <= tEnd; t += tStep) {
        const x = Math.round(tToX(t)) + 0.5;
        if (x < pL || x > pR) continue;
        ctx.beginPath(); ctx.moveTo(x, pT); ctx.lineTo(x, pB); ctx.stroke();
        ctx.fillText(t.toFixed(tDec) + "s", x, pB + 4);
      }
      ctx.strokeStyle = "#404040";
      ctx.strokeRect(pL, pT, pW, pH);

      // Series
      ctx.save();
      ctx.beginPath(); ctx.rect(pL, pT, pW, pH); ctx.clip();
      for (let s = 0; s < keys.length; s++) {
        const d = allData[s];
        if (!d) continue;
        const [ts, vs] = d;
        if (ts.length === 0) continue;
        ctx.strokeStyle = SERIES_COLORS[s % SERIES_COLORS.length];
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < ts.length; i++) {
          if (ts[i] < tMin || ts[i] > tEnd) continue;
          const x = tToX(ts[i]);
          const y = vToY(vs[i]);
          if (!started) { ctx.moveTo(x, y); started = true; }
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();

      // Crosshair
      const mx = view.mouseX, my = view.mouseY;
      if (mx >= pL && mx <= pR && my >= pT && my <= pB) {
        ctx.strokeStyle = "rgba(99,102,241,0.5)";
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(mx, pT); ctx.lineTo(mx, pB);
        ctx.moveTo(pL, my); ctx.lineTo(pR, my);
        ctx.stroke();
        ctx.setLineDash([]);
        const crossT = tMin + ((mx - pL) / pW) * (tEnd - tMin);
        const crossV = yMax - ((my - pT) / pH) * (yMax - yMin);
        ctx.fillStyle = "#6366f1";
        ctx.font = "9px system-ui,sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.fillText(crossT.toFixed(2) + "s", mx, pT - 1);
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(crossV.toFixed(3), pR + 2, my);
      }

      // Legend
      ctx.font = "10px system-ui,sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      for (let s = 0; s < keys.length; s++) {
        const color = SERIES_COLORS[s % SERIES_COLORS.length];
        const label = labels[s]?.includes("→")
          ? labels[s].split("→").pop()!.trim()
          : labels[s] ?? keys[s];
        const ly = pT + 4 + s * 14;
        ctx.fillStyle = color;
        ctx.fillRect(pL + 4, ly + 2, 10, 3);
        ctx.fillStyle = "#a3a3a3";
        ctx.fillText(label, pL + 18, ly);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [dpr]);

  // Mouse interaction — stopPropagation prevents grid drag
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const view = viewRef.current;

    const onMove = (e: MouseEvent) => {
      const r = canvas.getBoundingClientRect();
      view.mouseX = e.clientX - r.left;
      view.mouseY = e.clientY - r.top;
    };
    const onLeave = () => { view.mouseX = -1; view.mouseY = -1; };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const factor = e.deltaY > 0 ? 1.15 : 0.87;
      view.timeWindow = Math.max(1, Math.min(300, view.timeWindow * factor));
    };

    const onDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      e.stopPropagation(); // prevent grid drag
      view.autoFollow = false;
      onLiveRef.current?.(false);
      if (view.offsetTime === 0) view.offsetTime = performance.now() / 1000;

      const startX = e.clientX;
      const startOffset = view.offsetTime;
      const { w } = sizeRef.current;
      const plotW = w - PAD.left - PAD.right;
      const secPerPx = view.timeWindow / plotW;

      const drag = (de: MouseEvent) => {
        view.offsetTime = startOffset - (de.clientX - startX) * secPerPx;
      };
      const up = () => {
        window.removeEventListener("mousemove", drag);
        window.removeEventListener("mouseup", up);
      };
      window.addEventListener("mousemove", drag);
      window.addEventListener("mouseup", up);
    };

    const onPointerDown = (e: PointerEvent) => {
      e.stopPropagation(); // prevent grid drag
    };

    const onDbl = () => {
      view.autoFollow = true;
      view.autoScale = true;
      view.timeWindow = 30;
      onLiveRef.current?.(true);
    };

    canvas.addEventListener("mousemove", onMove);
    canvas.addEventListener("mouseleave", onLeave);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("mousedown", onDown);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("dblclick", onDbl);

    return () => {
      canvas.removeEventListener("mousemove", onMove);
      canvas.removeEventListener("mouseleave", onLeave);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("mousedown", onDown);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("dblclick", onDbl);
    };
  }, []);

  return (
    <div ref={wrapRef} className="h-full w-full overflow-hidden bg-neutral-900 relative">
      <canvas ref={canvasRef} className="absolute inset-0" />
    </div>
  );
}
