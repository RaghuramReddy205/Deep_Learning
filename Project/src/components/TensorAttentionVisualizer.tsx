import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, SlidersHorizontal } from 'lucide-react';
import { SAMPLE_DATASETS } from '../data/projectData';
import type { InferenceResponsePayload } from '../types/inference';
import {
  MetricTile,
  ResearchPanel,
  SectionHeader,
  SegmentedTabs,
} from './ui/ResearchPanel';

interface TensorAttentionVisualizerProps {
  isDark: boolean;
  activeImageUrl: string;
  latestResult: InferenceResponsePayload | null;
}

type LayerKey = 'L2' | 'L6' | 'L10' | 'L12';

const LAYER_CONFIG: Record<
  LayerKey,
  { label: string; sharpness: number; bias: number; description: string }
> = {
  L2: {
    label: 'Layer 2 · Edges',
    sharpness: 0.72,
    bias: 0.14,
    description: 'Low-level spatial gradients, contours, and high-frequency patch textures.',
  },
  L6: {
    label: 'Layer 6 · Parts',
    sharpness: 1.05,
    bias: 0.04,
    description: 'Mid-level semantic object parts and geometric bounding structures.',
  },
  L10: {
    label: 'Layer 10 · Global',
    sharpness: 1.38,
    bias: -0.02,
    description: 'Long-range self-attention linking interacting objects across the scene.',
  },
  L12: {
    label: 'Layer 12 · Fusion',
    sharpness: 1.65,
    bias: -0.04,
    description: 'Final multi-head attention aggregation feeding classification and box logits.',
  },
};

function heatColor(weight: number, alpha = 0.62): string {
  const w = Math.max(0, Math.min(1, weight));
  if (w < 0.35) {
    const t = w / 0.35;
    return `rgba(${Math.round(8 + t * 6)}, ${Math.round(52 + t * 110)}, ${Math.round(92 + t * 120)}, ${alpha * (0.35 + t * 0.5)})`;
  }
  if (w < 0.7) {
    const t = (w - 0.35) / 0.35;
    return `rgba(${Math.round(14 + t * 104)}, ${Math.round(162 + t * 44)}, ${Math.round(212 - t * 185)}, ${alpha * (0.7 + t * 0.25)})`;
  }
  const t = (w - 0.7) / 0.3;
  return `rgba(${Math.round(118 + t * 88)}, ${Math.round(206 + t * 44)}, ${Math.round(27 - t * 12)}, ${Math.min(0.88, alpha + 0.22)})`;
}

export const TensorAttentionVisualizer: React.FC<TensorAttentionVisualizerProps> = ({
  isDark,
  activeImageUrl,
  latestResult,
}) => {
  const graphCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [layer, setLayer] = useState<LayerKey>('L12');
  const [headIndex, setHeadIndex] = useState<number>(0); // 0 = Multi-Head Mean, 1..8 = Individual Head
  const [weightThreshold, setWeightThreshold] = useState<number>(0.32);
  const [animating, setAnimating] = useState<boolean>(true);
  const [probedCell, setProbedCell] = useState<{ r: number; c: number } | null>(null);
  const [overlayOpacity, setOverlayOpacity] = useState<number>(0.62);

  // Derive 8x8 attention matrix modulated cleanly by layer depth and head specialization
  const baseMatrix = useMemo(() => {
    if (latestResult?.attentionMap?.length === 8) {
      return latestResult.attentionMap;
    }
    return SAMPLE_DATASETS[0].fallbackAttention;
  }, [latestResult]);

  const activeMatrix = useMemo(() => {
    const cfg = LAYER_CONFIG[layer];
    return baseMatrix.map((row, r) =>
      row.map((val, c) => {
        let headMod = 1.0;
        if (headIndex > 0) {
          // Each attention head specializes in slightly shifted spatial frequency/quadrant
          const angle = ((headIndex - 1) / 8) * Math.PI * 2;
          const dr = (r - 3.5) / 3.5;
          const dc = (c - 3.5) / 3.5;
          const directional = 0.76 + 0.34 * (Math.cos(angle) * dc + Math.sin(angle) * dr + 0.5);
          headMod = Math.max(0.35, Math.min(1.25, directional));
        }
        const shaped = Math.pow(Math.max(0.02, val * headMod), cfg.sharpness) + cfg.bias;
        return Number(Math.max(0.03, Math.min(0.995, shaped)).toFixed(3));
      })
    );
  }, [baseMatrix, layer, headIndex]);

  // Extract top-8 salient patch tokens for the real-time attention flow graph
  const topPatchTokens = useMemo(() => {
    const cells: { r: number; c: number; weight: number; label: string }[] = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        cells.push({ r, c, weight: activeMatrix[r][c], label: `P[${r},${c}]` });
      }
    }
    cells.sort((a, b) => b.weight - a.weight);
    return cells.slice(0, 8);
  }, [activeMatrix]);

  // Output class/detection tokens connected to attention heads
  const outputTokens = useMemo(() => {
    if (latestResult?.detections?.length) {
      return latestResult.detections.slice(0, 5).map((d) => ({
        label: d.label,
        score: d.confidence,
      }));
    }
    return SAMPLE_DATASETS[0].fallbackDetections.slice(0, 5).map((d) => ({
      label: d.label,
      score: d.confidence,
    }));
  }, [latestResult]);

  const stats = useMemo(() => {
    let maxW = 0;
    let sumW = 0;
    let entropy = 0;
    let peakR = 0;
    let peakC = 0;
    const flat: number[] = [];

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const w = activeMatrix[r][c];
        flat.push(w);
        sumW += w;
        if (w > maxW) {
          maxW = w;
          peakR = r;
          peakC = c;
        }
      }
    }
    for (const w of flat) {
      const p = w / Math.max(sumW, 1e-6);
      if (p > 0) entropy -= p * Math.log2(p);
    }

    return {
      maxW: maxW.toFixed(3),
      peakCoord: `(${peakR}, ${peakC})`,
      meanW: (sumW / 64).toFixed(3),
      entropy: entropy.toFixed(2),
    };
  }, [activeMatrix]);

  // Real-time animated Canvas Attention Weight Tensor Graph
  useEffect(() => {
    const canvas = graphCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;
    let lastTime = performance.now();

    const draw = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.08);
      lastTime = now;
      if (animating) {
        phase += dt * 1.45;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssW = canvas.clientWidth || 620;
      const cssH = canvas.clientHeight || 370;
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Background
      ctx.fillStyle = isDark ? '#070C15' : '#F8FAFC';
      ctx.fillRect(0, 0, cssW, cssH);

      // Subtle architectural grid
      ctx.strokeStyle = isDark ? 'rgba(148,163,184,0.07)' : 'rgba(15,23,42,0.06)';
      ctx.lineWidth = 1;
      for (let x = 24; x < cssW; x += 36) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, cssH);
        ctx.stroke();
      }
      for (let y = 24; y < cssH; y += 36) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(cssW, y);
        ctx.stroke();
      }

      const col1X = Math.max(72, cssW * 0.14);
      const col2X = cssW * 0.5;
      const col3X = Math.min(cssW - 96, cssW * 0.84);

      const headerY = 24;
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.fillStyle = isDark ? '#94A3B8' : '#475569';
      ctx.textAlign = 'center';
      ctx.fillText('SPATIAL PATCHES (Q)', col1X, headerY);
      ctx.fillText('ATTENTION HEADS (QKᵀ/√d)', col2X, headerY);
      ctx.fillText('DECODED TOKENS (V)', col3X, headerY);

      const topPad = 48;
      const bottomPad = 24;
      const usableH = cssH - topPad - bottomPad;

      // Compute node coordinates
      const patchNodes = topPatchTokens.map((tok, i) => ({
        ...tok,
        x: col1X,
        y: topPad + (i / Math.max(topPatchTokens.length - 1, 1)) * usableH,
      }));

      const headNodes = Array.from({ length: 6 }, (_, i) => ({
        label: `Head ${i + 1}`,
        x: col2X,
        y: topPad + 14 + (i / 5) * (usableH - 28),
        active: headIndex === 0 || headIndex === i + 1,
      }));

      const outNodes = outputTokens.map((tok, i) => ({
        ...tok,
        x: col3X,
        y: topPad + 22 + (i / Math.max(outputTokens.length - 1, 1)) * (usableH - 44),
      }));

      // Draw weighted bezier attention edges (Patches -> Heads)
      patchNodes.forEach((pNode, pi) => {
        const isProbed =
          probedCell !== null && probedCell.r === pNode.r && probedCell.c === pNode.c;

        headNodes.forEach((hNode, hi) => {
          const affinity =
            pNode.weight * (0.55 + 0.45 * Math.sin(pi * 1.1 + hi * 1.7 + 0.6));
          if (affinity < weightThreshold && !isProbed) return;

          const alpha = isProbed
            ? 0.92
            : hNode.active
            ? Math.min(0.78, affinity * 0.85)
            : 0.1;

          const pulse = 0.5 + 0.5 * Math.sin(phase * 1.8 - pi * 0.5 - hi * 0.7);
          ctx.beginPath();
          ctx.moveTo(pNode.x + 28, pNode.y);
          const cpX = (pNode.x + hNode.x) / 2;
          ctx.bezierCurveTo(cpX, pNode.y, cpX, hNode.y, hNode.x - 28, hNode.y);
          ctx.strokeStyle = isProbed
            ? `rgba(142, 224, 0, ${alpha})`
            : hi % 2 === 0
            ? `rgba(118, 185, 0, ${alpha * (0.65 + 0.35 * pulse)})`
            : `rgba(6, 182, 212, ${alpha * (0.65 + 0.35 * pulse)})`;
          ctx.lineWidth = isProbed ? 2.4 : 0.8 + affinity * 1.8;
          ctx.stroke();

          // Traveling tensor pulse dot along strong attention arcs
          if (affinity > Math.max(weightThreshold + 0.16, 0.52) && hNode.active) {
            const t = (phase * 0.32 + pi * 0.17 + hi * 0.11) % 1;
            const mt = 1 - t;
            const px =
              mt * mt * mt * (pNode.x + 28) +
              3 * mt * mt * t * cpX +
              3 * mt * t * t * cpX +
              t * t * t * (hNode.x - 28);
            const py =
              mt * mt * mt * pNode.y +
              3 * mt * mt * t * pNode.y +
              3 * mt * t * t * hNode.y +
              t * t * t * hNode.y;
            ctx.beginPath();
            ctx.arc(px, py, 2.4, 0, Math.PI * 2);
            ctx.fillStyle = hi % 2 === 0 ? '#8EE000' : '#22D3EE';
            ctx.fill();
          }
        });
      });

      // Draw weighted attention edges (Heads -> Output Tokens)
      headNodes.forEach((hNode, hi) => {
        outNodes.forEach((oNode, oi) => {
          const w = oNode.score * (0.6 + 0.4 * Math.cos(hi * 1.3 - oi * 1.1));
          if (w < weightThreshold) return;
          const alpha = hNode.active ? Math.min(0.8, w * 0.78) : 0.1;
          ctx.beginPath();
          ctx.moveTo(hNode.x + 28, hNode.y);
          const cpX = (hNode.x + oNode.x) / 2;
          ctx.bezierCurveTo(cpX, hNode.y, cpX, oNode.y, oNode.x - 42, oNode.y);
          ctx.strokeStyle =
            oi % 2 === 0
              ? `rgba(142, 224, 0, ${alpha})`
              : `rgba(34, 211, 238, ${alpha})`;
          ctx.lineWidth = 0.8 + w * 2.0;
          ctx.stroke();
        });
      });

      // Draw Patch Nodes (Col 1)
      patchNodes.forEach((node) => {
        const isProbed =
          probedCell !== null && probedCell.r === node.r && probedCell.c === node.c;
        ctx.fillStyle = isDark ? '#0D1525' : '#FFFFFF';
        ctx.strokeStyle = isProbed ? '#8EE000' : isDark ? '#334155' : '#CBD5E1';
        ctx.lineWidth = isProbed ? 2 : 1;
        ctx.beginPath();
        ctx.roundRect(node.x - 34, node.y - 12, 68, 24, 6);
        ctx.fill();
        ctx.stroke();

        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.fillStyle = isProbed ? '#8EE000' : isDark ? '#E2E8F0' : '#0F172A';
        ctx.textAlign = 'center';
        ctx.fillText(`${node.label}`, node.x, node.y + 3.5);
      });

      // Draw Head Nodes (Col 2)
      headNodes.forEach((node) => {
        ctx.fillStyle = node.active
          ? isDark
            ? '#10231A'
            : '#ECFCCB'
          : isDark
          ? '#0B111D'
          : '#F1F5F9';
        ctx.strokeStyle = node.active ? '#76B900' : isDark ? '#1E293B' : '#CBD5E1';
        ctx.lineWidth = node.active ? 1.5 : 1;
        ctx.beginPath();
        ctx.roundRect(node.x - 30, node.y - 13, 60, 26, 6);
        ctx.fill();
        ctx.stroke();

        ctx.font = '600 10px "JetBrains Mono", monospace';
        ctx.fillStyle = node.active
          ? isDark
            ? '#8EE000'
            : '#3F7300'
          : isDark
          ? '#64748B'
          : '#94A3B8';
        ctx.textAlign = 'center';
        ctx.fillText(node.label, node.x, node.y + 3.5);
      });

      // Draw Output Token Nodes (Col 3)
      outNodes.forEach((node) => {
        ctx.fillStyle = isDark ? '#0D1B2A' : '#FFFFFF';
        ctx.strokeStyle = isDark ? '#0891B2' : '#06B6D4';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.roundRect(node.x - 46, node.y - 14, 92, 28, 6);
        ctx.fill();
        ctx.stroke();

        ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = isDark ? '#F1F5F9' : '#0F172A';
        ctx.textAlign = 'center';
        const shortLabel =
          node.label.length > 11 ? `${node.label.slice(0, 10)}…` : node.label;
        ctx.fillText(shortLabel, node.x, node.y - 1);

        ctx.font = '500 9.5px "JetBrains Mono", monospace';
        ctx.fillStyle = isDark ? '#22D3EE' : '#0891B2';
        ctx.fillText(`${(node.score * 100).toFixed(1)}%`, node.x, node.y + 10);
      });

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [isDark, topPatchTokens, outputTokens, weightThreshold, animating, headIndex, probedCell]);

  const probedWeight =
    probedCell !== null ? activeMatrix[probedCell.r][probedCell.c] : null;

  return (
    <section id="attention" className="py-20 sm:py-24 px-5 sm:px-8">
      <div className="mx-auto max-w-[1320px]">
        <SectionHeader
          index="04"
          category="Real-Time Tensor Interpretability"
          title="Neural Network Attention Weights & Tensor Flow Graph"
          description="Inspect real-time multi-head self-attention weights across spatial 8×8 image patches and trace how high-saliency tensors flow into final classification and detection heads."
        />

        {/* Controls Bar */}
        <ResearchPanel className="mb-6" contentClassName="p-4 sm:p-5" accent="cyan">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <SegmentedTabs
                ariaLabel="Transformer layer depth"
                value={layer}
                onChange={setLayer}
                options={[
                  { value: 'L2', label: 'Layer 2' },
                  { value: 'L6', label: 'Layer 6' },
                  { value: 'L10', label: 'Layer 10' },
                  { value: 'L12', label: 'Layer 12' },
                ]}
              />

              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-500 dark:text-slate-400 mr-1">Head:</span>
                {[0, 1, 2, 3, 4, 5, 6].map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setHeadIndex(h)}
                    className={`px-2.5 py-1.5 rounded-md font-mono-tabular text-xs font-medium transition-colors cursor-pointer ${
                      headIndex === h
                        ? 'bg-[#4D8B00] dark:bg-[#76B900] text-white dark:text-slate-950'
                        : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-[#76B900]'
                    }`}
                  >
                    {h === 0 ? 'Mean' : `H${h}`}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2 text-xs">
                <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
                <label htmlFor="attn-thresh" className="text-slate-500 dark:text-slate-400">
                  Edge Cutoff {weightThreshold.toFixed(2)}
                </label>
                <input
                  id="attn-thresh"
                  type="range"
                  min={0.1}
                  max={0.75}
                  step={0.05}
                  value={weightThreshold}
                  onChange={(e) => setWeightThreshold(Number(e.target.value))}
                  className="w-24 accent-[#76B900] cursor-pointer"
                />
              </div>

              <button
                type="button"
                onClick={() => setAnimating((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1525] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#76B900] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {animating ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{animating ? 'Pause Flow' : 'Resume Flow'}</span>
              </button>
            </div>
          </div>
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            {LAYER_CONFIG[layer].label} — {LAYER_CONFIG[layer].description}
          </p>
        </ResearchPanel>

        {/* 2-Column Interactive Heatmap + Live Attention Flow Graph */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: Interactive 8x8 Spatial Attention Heatmap */}
          <ResearchPanel
            className="lg:col-span-5"
            kicker="8×8 Spatial Patch Saliency · Hover or tap any cell"
            title="Spatial Attention Weight Matrix"
            accent="green"
            headerRight={
              <div className="flex items-center gap-2 text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                <span>Opacity</span>
                <input
                  type="range"
                  aria-label="Heatmap overlay opacity"
                  min={0.2}
                  max={0.95}
                  step={0.05}
                  value={overlayOpacity}
                  onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                  className="w-16 accent-[#76B900] cursor-pointer"
                />
              </div>
            }
          >
            <div className="relative overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950 aspect-[4/3]">
              <img
                src={activeImageUrl}
                alt="Spatial attention map target image"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              {/* Interactive 8x8 heatmap grid overlay */}
              <div
                className="absolute inset-0 grid grid-cols-8 grid-rows-8 cursor-crosshair"
                onMouseLeave={() => setProbedCell(null)}
              >
                {activeMatrix.map((row, r) =>
                  row.map((weight, c) => {
                    const isHovered = probedCell?.r === r && probedCell?.c === c;
                    return (
                      <button
                        key={`${r}-${c}`}
                        type="button"
                        aria-label={`Attention patch row ${r} column ${c}, weight ${weight.toFixed(2)}`}
                        onMouseEnter={() => setProbedCell({ r, c })}
                        onClick={() => setProbedCell({ r, c })}
                        style={{
                          backgroundColor: heatColor(weight, overlayOpacity),
                        }}
                        className={`relative border border-white/10 transition-transform duration-100 focus-visible:outline-2 focus-visible:outline-white ${
                          isHovered ? 'ring-2 ring-white z-10' : ''
                        }`}
                      >
                        <span className="sr-only">{weight.toFixed(2)}</span>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Corner Probe Coordinate Readout */}
              <div className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-md bg-[#05080F]/88 border border-slate-700/80 px-2.5 py-1.5 font-mono-tabular text-[11px] text-slate-100">
                {probedCell !== null && probedWeight !== null ? (
                  <>
                    Patch ({probedCell.r},{probedCell.c}) · α ={' '}
                    <span className="text-[#8EE000] font-semibold">
                      {probedWeight.toFixed(3)}
                    </span>
                  </>
                ) : (
                  <>Peak Attention {stats.peakCoord} · α = {stats.maxW}</>
                )}
              </div>
            </div>

            {/* Calibrated Color Scale Legend */}
            <div className="mt-4">
              <div className="h-2 w-full rounded-full bg-gradient-to-r from-[#08345C] via-[#06B6D4] via-60% to-[#CEFA0F]" />
              <div className="mt-1.5 flex items-center justify-between font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                <span>0.00 (Background)</span>
                <span>0.50 (Mid Saliency)</span>
                <span>1.00 (Peak Focus)</span>
              </div>
            </div>
          </ResearchPanel>

          {/* Right: Real-Time Multi-Head Attention Tensor Flow Graph */}
          <ResearchPanel
            className="lg:col-span-7 flex flex-col justify-between"
            kicker="softmax(Q · Kᵀ / √d_k) · V — Real-Time Tensor Flow"
            title="Live Multi-Head Attention Connectivity Graph"
            accent="cyan"
          >
            <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
              <canvas
                ref={graphCanvasRef}
                className="block h-[340px] sm:h-[370px] w-full"
                aria-label="Real-time animated neural attention weight graph"
              />
            </div>

            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <MetricTile label="Peak Weight α" value={stats.maxW} tone="green" />
              <MetricTile label="Peak Patch" value={stats.peakCoord} tone="cyan" />
              <MetricTile label="Mean Activation" value={stats.meanW} />
              <MetricTile label="Attention Entropy" value={stats.entropy} unit="bits" />
            </div>
          </ResearchPanel>
        </div>
      </div>
    </section>
  );
};
