import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, FileJson, FileSpreadsheet, FileText } from 'lucide-react';
import { BENCHMARK_MODEL_PROFILES } from '../data/projectData';
import type {
  InferenceResponsePayload,
  ModelArchitectureId,
  TrainingLogEntry,
} from '../types/inference';
import {
  MetricTile,
  ResearchPanel,
  SectionHeader,
  SegmentedTabs,
} from './ui/ResearchPanel';

interface GpuDashboardProps {
  isDark: boolean;
  latestResult: InferenceResponsePayload | null;
  logs: TrainingLogEntry[];
}

type BatchSizeKey = '1' | '4' | '16' | '32';
type LogFilter = 'ALL' | 'TRAINING' | 'OPTIMIZATION' | 'INFERENCE';

const BATCH_LATENCY_MULT: Record<BatchSizeKey, { cuda: number; cpu: number; vram: number; util: number }> = {
  '1': { cuda: 1.0, cpu: 1.0, vram: 1.0, util: 68 },
  '4': { cuda: 1.95, cpu: 3.85, vram: 1.55, util: 84 },
  '16': { cuda: 4.85, cpu: 15.4, vram: 2.85, util: 94 },
  '32': { cuda: 8.6, cpu: 31.2, vram: 4.4, util: 98 },
};

export const GpuDashboard: React.FC<GpuDashboardProps> = ({
  isDark,
  latestResult,
  logs,
}) => {
  const [selectedModel, setSelectedModel] = useState<ModelArchitectureId>('yolov8s-trt');
  const [batchSize, setBatchSize] = useState<BatchSizeKey>('1');
  const [logFilter, setLogFilter] = useState<LogFilter>('ALL');

  const profile = BENCHMARK_MODEL_PROFILES[selectedModel];
  const mult = BATCH_LATENCY_MULT[batchSize];
  const batchNum = Number(batchSize);

  const cpuLatencyMs = Number((profile.cpuMs * mult.cpu).toFixed(2));
  const cudaTrtMs = Number((profile.tensorRtFp16Ms * mult.cuda).toFixed(2));
  const speedup = Number((cpuLatencyMs / cudaTrtMs).toFixed(1));
  const vramMb = Math.round(profile.vramMb * mult.vram);
  const vramPct = Number(((vramMb / 16384) * 100).toFixed(1));
  const throughputFps = Math.round((batchNum / cudaTrtMs) * 1000);

  // Chart 1: Stage optimization latency progression
  const optimizationStageData = useMemo(
    () => [
      {
        stage: 'PyTorch CPU',
        latencyMs: Number((profile.cpuMs * mult.cpu).toFixed(2)),
        fill: '#F59E0B',
      },
      {
        stage: 'PyTorch CUDA',
        latencyMs: Number((profile.pytorchCudaMs * mult.cuda).toFixed(2)),
        fill: '#38BDF8',
      },
      {
        stage: 'ONNX CUDA',
        latencyMs: Number((profile.onnxCudaMs * mult.cuda).toFixed(2)),
        fill: '#06B6D4',
      },
      {
        stage: 'TRT FP16',
        latencyMs: Number((profile.tensorRtFp16Ms * mult.cuda).toFixed(2)),
        fill: '#76B900',
      },
      {
        stage: 'TRT INT8',
        latencyMs: Number((profile.tensorRtInt8Ms * mult.cuda).toFixed(2)),
        fill: '#8EE000',
      },
    ],
    [profile, mult]
  );

  // Chart 2: Throughput scaling across batch sizes
  const throughputScalingData = useMemo(() => {
    const batches: BatchSizeKey[] = ['1', '4', '16', '32'];
    return batches.map((b) => {
      const m = BATCH_LATENCY_MULT[b];
      const n = Number(b);
      const trtFps = Math.round((n / (profile.tensorRtFp16Ms * m.cuda)) * 1000);
      const onnxFps = Math.round((n / (profile.onnxCudaMs * m.cuda)) * 1000);
      const cpuFps = Math.max(1, Math.round((n / (profile.cpuMs * m.cpu)) * 1000));
      return {
        batch: `Batch ${b}`,
        tensorRtFps: trtFps,
        onnxFps,
        cpuFps,
      };
    });
  }, [profile]);

  // Chart 3: Per-stage kernel breakdown
  const kernelBreakdownData = useMemo(
    () => [
      { name: 'Pinned H2D DMA', ms: Number((0.28 * Math.sqrt(batchNum)).toFixed(2)), fill: '#38BDF8' },
      { name: 'CUDA Preprocess', ms: Number((0.64 * Math.sqrt(batchNum)).toFixed(2)), fill: '#22D3EE' },
      { name: 'TensorRT FP16 Kernel', ms: cudaTrtMs, fill: '#76B900' },
      { name: 'EfficientNMS & D2H', ms: Number((0.34 * Math.sqrt(batchNum)).toFixed(2)), fill: '#10B981' },
    ],
    [batchNum, cudaTrtMs]
  );

  const filteredLogs = useMemo(() => {
    if (logFilter === 'ALL') return logs;
    if (logFilter === 'TRAINING') return logs.filter((l) => l.stage === 'TRAINING');
    if (logFilter === 'OPTIMIZATION') {
      return logs.filter(
        (l) => l.stage === 'ONNX_EXPORT' || l.stage === 'TENSORRT_BUILD'
      );
    }
    return logs.filter((l) => l.stage === 'INFERENCE');
  }, [logs, logFilter]);

  // Real browser file download helpers
  const triggerDownload = (content: string, filename: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const payload = {
      project: 'End-to-End CUDA-Optimised Deep Learning Inference Engine',
      exportedAt: new Date().toISOString(),
      selectedBenchmarkProfile: {
        model: profile.name,
        batchSize: batchNum,
        cpuLatencyMs,
        cudaTensorRtFp16Ms: cudaTrtMs,
        speedupFactor: speedup,
        vramMb,
        throughputFps,
      },
      latestLiveInference: latestResult,
      logs,
    };
    triggerDownload(
      JSON.stringify(payload, null, 2),
      `cuda-inference-logs-${Date.now()}.json`,
      'application/json'
    );
  };

  const handleExportCsv = () => {
    const headers = [
      'ID',
      'Timestamp',
      'Stage',
      'Epoch',
      'Model',
      'Loss',
      'mAP50',
      'Latency_ms',
      'VRAM_MB',
      'Device',
      'Status',
      'Notes',
    ];
    const rows = logs.map((l) =>
      [
        l.id,
        l.timestamp,
        l.stage,
        l.epoch ?? '',
        `"${l.model}"`,
        l.loss ?? '',
        l.mAP50 ?? '',
        l.latencyMs,
        l.vramMb,
        `"${l.device}"`,
        l.status,
        `"${l.notes.replace(/"/g, '""')}"`,
      ].join(',')
    );
    triggerDownload(
      [headers.join(','), ...rows].join('\n'),
      `cuda-training-inference-logs-${Date.now()}.csv`,
      'text/csv;charset=utf-8;'
    );
  };

  const handleExportMarkdown = () => {
    const lines = [
      '# End-to-End CUDA-Optimised Deep Learning Inference Engine — Benchmark & Training Log',
      '',
      `- Exported: ${new Date().toISOString()}`,
      `- Active Model Profile: ${profile.name} (${profile.params} params, ${profile.gflops})`,
      `- Batch Size: ${batchNum}`,
      `- CPU FP32 Latency: ${cpuLatencyMs} ms`,
      `- CUDA TensorRT FP16 Latency: ${cudaTrtMs} ms (${speedup}x speedup)`,
      `- Throughput: ${throughputFps} FPS`,
      `- GPU Memory Consumption: ${vramMb} MB / 16384 MB (${vramPct}%)`,
      '',
      '## Training, Export & Inference Execution Log',
      '',
      '| Timestamp | Stage | Model | Latency (ms) | VRAM (MB) | Device | Status | Notes |',
      '| --- | --- | --- | ---: | ---: | --- | --- | --- |',
      ...logs.map(
        (l) =>
          `| ${l.timestamp} | ${l.stage} | ${l.model} | ${l.latencyMs} | ${l.vramMb} | ${l.device} | ${l.status} | ${l.notes} |`
      ),
    ];
    triggerDownload(
      lines.join('\n'),
      `cuda-inference-report-${Date.now()}.md`,
      'text/markdown;charset=utf-8;'
    );
  };

  const axisTickColor = isDark ? '#94A3B8' : '#475569';
  const gridStroke = isDark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.08)';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0B111D' : '#FFFFFF',
    border: isDark ? '1px solid #1E293B' : '1px solid #CBD5E1',
    borderRadius: '8px',
    fontSize: '12px',
    color: isDark ? '#F1F5F9' : '#0F172A',
  };

  return (
    <section id="dashboard" className="py-20 sm:py-24 px-5 sm:px-8">
      <div className="mx-auto max-w-[1320px]">
        <SectionHeader
          index="05"
          category="GPU Telemetry & Benchmarks"
          title="CUDA GPU Performance Dashboard & Exportable Logs"
          description="Compare CPU FP32 baselines against CUDA, ONNX Runtime, and TensorRT FP16/INT8 engines across architectures and batch sizes, and export complete training and inference logs."
        />

        {/* Control Bar */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <SegmentedTabs
              ariaLabel="Benchmark model architecture"
              value={selectedModel}
              onChange={setSelectedModel}
              options={[
                { value: 'yolov8s-trt', label: 'YOLOv8s (11.2M)' },
                { value: 'resnet50-trt', label: 'ResNet-50 (25.6M)' },
                { value: 'vit-b16-trt', label: 'ViT-B/16 (86.6M)' },
              ]}
            />
            <SegmentedTabs
              ariaLabel="Inference batch size"
              value={batchSize}
              onChange={setBatchSize}
              options={[
                { value: '1', label: 'Batch 1' },
                { value: '4', label: 'Batch 4' },
                { value: '16', label: 'Batch 16' },
                { value: '32', label: 'Batch 32' },
              ]}
            />
          </div>

          <p className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
            {latestResult?.mode === 'live_backend'
              ? `Live Session Runs Recorded · Ref Hardware: NVIDIA T4 16GB`
              : 'Reference Benchmark Suite: NVIDIA T4 16GB · TensorRT 10.2'}
          </p>
        </div>

        {/* 6 Core Required GPU Telemetry Metrics */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
          <MetricTile
            label="CPU Inference Time"
            value={cpuLatencyMs}
            unit="ms"
            delta="PyTorch FP32 Baseline"
            tone="amber"
          />
          <MetricTile
            label="CUDA GPU Time"
            value={cudaTrtMs}
            unit="ms"
            delta="TensorRT FP16 Engine"
            tone="green"
          />
          <MetricTile
            label="Speed Improvement"
            value={`${speedup}×`}
            delta={`${throughputFps} FPS peak`}
            tone="cyan"
          />
          <MetricTile
            label="GPU Memory Used"
            value={vramMb}
            unit="MB"
            delta={`${vramPct}% of 16 GB VRAM`}
          />
          <MetricTile
            label="GPU SM Utilization"
            value={`${mult.util}%`}
            delta="Tensor Cores Active"
            tone="green"
          />
          <MetricTile
            label="Execution Status"
            value={latestResult ? 'Verified' : 'Ready'}
            delta={
              latestResult?.mode === 'live_backend'
                ? `Last API: ${latestResult.timings.serverRoundtripMs} ms`
                : 'Engine Warmed'
            }
            tone="cyan"
          />
        </div>

        {/* Utilization & VRAM Precision Progress Strips */}
        <ResearchPanel className="mb-6" contentClassName="p-5" accent="green">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  Streaming Multiprocessor (SM) Compute Occupancy
                </span>
                <span className="font-mono-tabular font-semibold text-[#4D8B00] dark:text-[#8EE000]">
                  {mult.util}.0%
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#76B900] via-[#8EE000] to-cyan-400 transition-all duration-300"
                  style={{ width: `${mult.util}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  Allocated HBM / GDDR6 Device Memory
                </span>
                <span className="font-mono-tabular font-semibold text-cyan-700 dark:text-cyan-400">
                  {vramMb} MB / 16,384 MB ({vramPct}%)
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-[#76B900] transition-all duration-300"
                  style={{ width: `${Math.max(4, Math.min(100, vramPct * 2.5))}%` }}
                />
              </div>
            </div>
          </div>
        </ResearchPanel>

        {/* Interactive Recharts Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
          <ResearchPanel
            className="lg:col-span-5"
            kicker="Latency Reduction Curve (Lower is Better)"
            title="Optimization Stage Comparison (ms)"
            accent="cyan"
          >
            <div className="h-[270px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={optimizationStageData}
                  margin={{ top: 10, right: 12, left: -12, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="stage"
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    unit="ms"
                  />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="latencyMs" name="Latency (ms)" radius={[6, 6, 0, 0]}>
                    {optimizationStageData.map((entry) => (
                      <Cell key={entry.stage} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ResearchPanel>

          <ResearchPanel
            className="lg:col-span-4"
            kicker="Batch Scaling Efficiency (Higher is Better)"
            title="Throughput Scaling (FPS)"
            accent="green"
          >
            <div className="h-[270px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={throughputScalingData}
                  margin={{ top: 10, right: 12, left: -12, bottom: 5 }}
                >
                  <defs>
                    <linearGradient id="trtFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#76B900" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#76B900" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="onnxFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#06B6D4" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="batch"
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Area
                    type="monotone"
                    dataKey="tensorRtFps"
                    name="TensorRT FP16 (FPS)"
                    stroke="#76B900"
                    strokeWidth={2.2}
                    fill="url(#trtFill)"
                  />
                  <Area
                    type="monotone"
                    dataKey="onnxFps"
                    name="ONNX CUDA (FPS)"
                    stroke="#06B6D4"
                    strokeWidth={1.8}
                    fill="url(#onnxFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </ResearchPanel>

          <ResearchPanel
            className="lg:col-span-3"
            kicker="End-to-End CUDA Profile"
            title="Kernel Breakdown (ms)"
          >
            <div className="h-[270px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={kernelBreakdownData}
                  layout="vertical"
                  margin={{ top: 8, right: 16, left: 6, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={110}
                    tick={{ fill: axisTickColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Bar dataKey="ms" name="Duration (ms)" radius={[0, 5, 5, 0]}>
                    {kernelBreakdownData.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ResearchPanel>
        </div>

        {/* Exportable Training & Live Inference Logs Panel */}
        <ResearchPanel
          kicker="Reproducible Academic Telemetry · Downloadable Artifacts"
          title="Exportable Training, TensorRT Build & Live Inference Logs"
          accent="green"
          headerRight={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1525] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#76B900] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileJson className="h-3.5 w-3.5 text-[#4D8B00] dark:text-[#8EE000]" />
                <span>Export JSON</span>
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1525] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#76B900] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-400" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                onClick={handleExportMarkdown}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#4D8B00] dark:bg-[#76B900] px-3 py-1.5 text-xs font-semibold text-white dark:text-slate-950 hover:bg-[#3F7300] dark:hover:bg-[#8EE000] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Export Report (.md)</span>
              </button>
            </div>
          }
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <SegmentedTabs
              ariaLabel="Filter training and inference logs"
              value={logFilter}
              onChange={setLogFilter}
              options={[
                { value: 'ALL', label: `All Entries (${logs.length})` },
                { value: 'TRAINING', label: 'Training Epochs' },
                { value: 'OPTIMIZATION', label: 'ONNX & TensorRT' },
                { value: 'INFERENCE', label: 'Session Inference Runs' },
              ]}
            />
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <Download className="h-3.5 w-3.5" />
              New Live Demo runs append automatically to exportable logs
            </span>
          </div>

          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-[#070B14] border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Stage</th>
                  <th className="px-4 py-3 font-medium">Model / Artifact</th>
                  <th className="px-4 py-3 font-medium text-right">Loss / mAP</th>
                  <th className="px-4 py-3 font-medium text-right">Latency</th>
                  <th className="px-4 py-3 font-medium text-right">VRAM</th>
                  <th className="px-4 py-3 font-medium">Execution Device</th>
                  <th className="px-4 py-3 font-medium">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70 font-mono-tabular">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center font-sans text-slate-500">
                      No entries in this category yet. Run the Live Inference Demo above to record live session runs.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((entry) => (
                    <tr
                      key={entry.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-900/40 transition-colors"
                    >
                      <td className="px-4 py-3 whitespace-nowrap font-semibold text-[#4D8B00] dark:text-[#8EE000]">
                        {entry.stage}
                        {entry.epoch ? ` · E${entry.epoch}` : ''}
                      </td>
                      <td className="px-4 py-3 font-sans font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {entry.model}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap text-slate-700 dark:text-slate-300">
                        {entry.loss !== undefined ? `L:${entry.loss.toFixed(3)}` : '—'}
                        {entry.mAP50 !== undefined ? ` / ${(entry.mAP50 * 100).toFixed(1)}%` : ''}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap text-slate-900 dark:text-white font-semibold">
                        {entry.latencyMs.toFixed(2)} ms
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap text-slate-600 dark:text-slate-400">
                        {entry.vramMb} MB
                      </td>
                      <td className="px-4 py-3 font-sans text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {entry.device}
                      </td>
                      <td className="px-4 py-3 font-sans text-slate-500 dark:text-slate-400 max-w-xs truncate">
                        {entry.notes}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </ResearchPanel>
      </div>
    </section>
  );
};
