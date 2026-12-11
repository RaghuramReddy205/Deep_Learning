import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MoveHorizontal } from 'lucide-react';
import { SAMPLE_DATASETS } from '../data/projectData';
import type { InferenceResponsePayload } from '../types/inference';
import {
  MetricTile,
  ResearchPanel,
  SectionHeader,
  SegmentedTabs,
} from './ui/ResearchPanel';

interface ResultsSectionProps {
  isDark: boolean;
  latestResult: InferenceResponsePayload | null;
  activeImageUrl: string;
}

const LATENCY_RESULTS_DATA = [
  { runtime: 'PyTorch CPU', latency: 68.4, speedup: 1.0, fill: '#F59E0B' },
  { runtime: 'PyTorch CUDA', latency: 11.2, speedup: 6.1, fill: '#38BDF8' },
  { runtime: 'ONNX CUDA', latency: 6.8, speedup: 10.1, fill: '#06B6D4' },
  { runtime: 'TensorRT FP16', latency: 2.74, speedup: 24.9, fill: '#76B900' },
  { runtime: 'TensorRT INT8', latency: 1.86, speedup: 36.8, fill: '#8EE000' },
];

const BOX_PALETTE = ['#8EE000', '#22D3EE', '#38BDF8', '#A3E635', '#F59E0B'];

export const ResultsSection: React.FC<ResultsSectionProps> = ({
  isDark,
  latestResult,
  activeImageUrl,
}) => {
  const [datasetKey, setDatasetKey] = useState<string>(SAMPLE_DATASETS[0].id);
  const [splitPct, setSplitPct] = useState<number>(52);

  const selectedDataset =
    SAMPLE_DATASETS.find((s) => s.id === datasetKey) ?? SAMPLE_DATASETS[0];

  const isLatestLive = datasetKey === 'latest-live' && latestResult !== null;
  const displayImage = isLatestLive ? activeImageUrl : selectedDataset.imageUrl;
  const displayDetections = isLatestLive
    ? latestResult.detections
    : selectedDataset.fallbackDetections;
  const displayClasses = isLatestLive
    ? latestResult.classifications
    : selectedDataset.fallbackClassifications;

  const axisColor = isDark ? '#94A3B8' : '#475569';
  const gridColor = isDark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.08)';

  const tabOptions = [
    ...SAMPLE_DATASETS.map((s) => ({ value: s.id, label: s.title.split(' ')[0] + ' Scene' })),
    ...(latestResult ? [{ value: 'latest-live', label: 'Latest Live Run' }] : []),
  ];

  return (
    <section id="results" className="py-20 sm:py-24 px-5 sm:px-8">
      <div className="mx-auto max-w-[1320px]">
        <SectionHeader
          index="08"
          category="Empirical Evaluation"
          title="Experimental Results & Side-by-Side Output Verification"
          description="Slide across the comparison viewport to inspect raw RGB input frames against TensorRT decoded bounding boxes, class confidence scores, and CPU vs CUDA latency gains."
        />

        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <SegmentedTabs
            ariaLabel="Select evaluation result dataset"
            value={datasetKey}
            onChange={setDatasetKey}
            options={tabOptions}
          />
          <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
            {isLatestLive
              ? `Live Session Frame · ${displayDetections.length} Objects`
              : `${selectedDataset.domain} · ${selectedDataset.resolution}`}
          </span>
        </div>

        {/* Original vs Processed Split-Screen Comparison + Prediction Readout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch mb-6">
          <ResearchPanel
            className="lg:col-span-7"
            kicker="Interactive Before / After Inspection"
            title="Original Input Frame vs Processed Inference Output"
            accent="green"
            headerRight={
              <div className="flex items-center gap-2 text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
                <MoveHorizontal className="h-3.5 w-3.5 text-[#76B900]" />
                <span>Split {splitPct}%</span>
              </div>
            }
          >
            <div className="relative overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950 aspect-[4/3] select-none">
              {/* Base Layer: Processed Output Image (with bounding boxes) */}
              <img
                src={displayImage}
                alt="Processed deep learning inference output"
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <svg
                viewBox="0 0 1000 1000"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 h-full w-full"
              >
                {displayDetections.map((det, idx) => {
                  const [ymin, xmin, ymax, xmax] = det.box;
                  const color = BOX_PALETTE[idx % BOX_PALETTE.length];
                  return (
                    <rect
                      key={`res-${det.label}-${idx}`}
                      x={xmin}
                      y={ymin}
                      width={Math.max(12, xmax - xmin)}
                      height={Math.max(12, ymax - ymin)}
                      fill={color}
                      fillOpacity={0.12}
                      stroke={color}
                      strokeWidth={3.5}
                      vectorEffect="non-scaling-stroke"
                    />
                  );
                })}
              </svg>
              <div className="pointer-events-none absolute inset-0">
                {displayDetections.map((det, idx) => {
                  const [ymin, xmin] = det.box;
                  const color = BOX_PALETTE[idx % BOX_PALETTE.length];
                  return (
                    <div
                      key={`res-lbl-${det.label}-${idx}`}
                      style={{
                        top: `${Math.max(2, (ymin / 1000) * 100)}%`,
                        left: `${Math.min(80, (xmin / 1000) * 100)}%`,
                        borderColor: color,
                      }}
                      className="absolute -translate-y-full rounded-sm border bg-[#05080F]/90 px-1.5 py-0.5 font-mono-tabular text-[10px] text-white whitespace-nowrap"
                    >
                      <span style={{ color }}>{det.label}</span>{' '}
                      {(det.confidence * 100).toFixed(1)}%
                    </div>
                  );
                })}
              </div>

              {/* Clipped Top Layer: Raw Original Input Image */}
              <div
                style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                className="pointer-events-none absolute inset-0"
              >
                <img
                  src={displayImage}
                  alt="Original unmodified RGB input frame"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>

              {/* Vertical Split Divider Line */}
              <div
                aria-hidden="true"
                style={{ left: `${splitPct}%` }}
                className="pointer-events-none absolute inset-y-0 w-[2px] bg-[#8EE000] shadow-[0_0_12px_rgba(142,224,0,0.85)]"
              />

              {/* Corner Labels */}
              <span className="pointer-events-none absolute top-3 left-3 rounded bg-[#05080F]/85 px-2.5 py-1 text-[11px] font-medium text-slate-200">
                Original Input
              </span>
              <span className="pointer-events-none absolute top-3 right-3 rounded bg-[#05080F]/85 px-2.5 py-1 text-[11px] font-medium text-[#8EE000]">
                TensorRT Output
              </span>
            </div>

            <div className="mt-4 flex items-center gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                Original
              </span>
              <input
                type="range"
                aria-label="Compare original and processed output"
                min={5}
                max={95}
                value={splitPct}
                onChange={(e) => setSplitPct(Number(e.target.value))}
                className="w-full accent-[#76B900] cursor-pointer"
              />
              <span className="text-xs text-[#4D8B00] dark:text-[#8EE000] whitespace-nowrap">
                Processed
              </span>
            </div>
          </ResearchPanel>

          {/* Right Column: Predicted Labels & Confidence Scores */}
          <ResearchPanel
            className="lg:col-span-5 flex flex-col justify-between"
            kicker="Decoded Class & Localization Summary"
            title="Predicted Labels & Confidence Scores"
            accent="cyan"
          >
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
                Top-5 Semantic Classification Confidence
              </p>
              <div className="space-y-3">
                {displayClasses.map((cls, idx) => (
                  <div key={`${cls.label}-${idx}`}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {cls.label}
                      </span>
                      <span className="font-mono-tabular font-semibold text-[#4D8B00] dark:text-[#8EE000]">
                        {(cls.confidence * 100).toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#76B900] to-cyan-400"
                        style={{ width: `${Math.round(cls.confidence * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-slate-200/80 dark:border-slate-800/80 grid grid-cols-2 gap-3">
              <MetricTile
                label="Localized Objects"
                value={displayDetections.length}
                unit="boxes"
                tone="cyan"
              />
              <MetricTile
                label="Mean Box Conf."
                value={
                  displayDetections.length > 0
                    ? `${(
                        (displayDetections.reduce((acc, d) => acc + d.confidence, 0) /
                          displayDetections.length) *
                        100
                      ).toFixed(1)}%`
                    : '—'
                }
                tone="green"
              />
            </div>
          </ResearchPanel>
        </div>

        {/* Bottom Row: CPU vs GPU Benchmark Table + Inference Latency Graph */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <ResearchPanel
            className="lg:col-span-6"
            kicker="Quantitative Speedup Analysis · YOLOv8s 640×640"
            title="CPU vs CUDA GPU Performance Comparison"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-2.5 pr-3 font-medium">Execution Runtime</th>
                    <th className="py-2.5 px-3 font-medium text-right">Latency</th>
                    <th className="py-2.5 px-3 font-medium text-right">Throughput</th>
                    <th className="py-2.5 pl-3 font-medium text-right">Speedup</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70 font-mono-tabular">
                  {LATENCY_RESULTS_DATA.map((row) => (
                    <tr key={row.runtime}>
                      <td className="py-3 pr-3 font-sans font-medium text-slate-900 dark:text-slate-100">
                        {row.runtime}
                      </td>
                      <td className="py-3 px-3 text-right text-slate-700 dark:text-slate-300">
                        {row.latency.toFixed(2)} ms
                      </td>
                      <td className="py-3 px-3 text-right text-slate-700 dark:text-slate-300">
                        {Math.round(1000 / row.latency)} FPS
                      </td>
                      <td className="py-3 pl-3 text-right font-semibold text-[#4D8B00] dark:text-[#8EE000]">
                        {row.speedup.toFixed(1)}×
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ResearchPanel>

          <ResearchPanel
            className="lg:col-span-6"
            kicker="End-to-End Inference Latency (ms)"
            title="Inference Latency Graph Across Optimization Stages"
            accent="green"
          >
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={LATENCY_RESULTS_DATA}
                  margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis
                    dataKey="runtime"
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    unit="ms"
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#0B111D' : '#FFFFFF',
                      border: isDark ? '1px solid #1E293B' : '1px solid #CBD5E1',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="latency" name="Latency (ms)" radius={[6, 6, 0, 0]}>
                    {LATENCY_RESULTS_DATA.map((entry) => (
                      <Cell key={entry.runtime} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ResearchPanel>
        </div>
      </div>
    </section>
  );
};
