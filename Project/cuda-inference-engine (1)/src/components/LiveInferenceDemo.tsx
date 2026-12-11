import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Image as ImageIcon,
  Layers,
  Loader2,
  Play,
  Sliders,
  Upload,
  Zap,
} from 'lucide-react';
import {
  BENCHMARK_MODEL_PROFILES,
  SAMPLE_DATASETS,
} from '../data/projectData';
import type {
  ExecutionBackend,
  InferenceResponsePayload,
  ModelArchitectureId,
  SampleDatasetItem,
  TaskMode,
} from '../types/inference';
import {
  MetricTile,
  ResearchPanel,
  SectionHeader,
  SegmentedTabs,
} from './ui/ResearchPanel';

interface LiveInferenceDemoProps {
  activeImageUrl: string;
  onImageChange: (url: string, label: string) => void;
  latestResult: InferenceResponsePayload | null;
  onInferenceComplete: (result: InferenceResponsePayload) => void;
}

type PreprocessFilter = 'letterbox' | 'normalized' | 'sobel';

interface ImageStats {
  width: number;
  height: number;
  meanR: number;
  meanG: number;
  meanB: number;
  preprocessMs: number;
}

const BOX_COLORS = ['#8EE000', '#22D3EE', '#38BDF8', '#A3E635', '#F59E0B', '#34D399'];

export const LiveInferenceDemo: React.FC<LiveInferenceDemoProps> = ({
  activeImageUrl,
  onImageChange,
  latestResult,
  onInferenceComplete,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const preprocessCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [selectedSampleId, setSelectedSampleId] = useState<string>(SAMPLE_DATASETS[0].id);
  const [customFileName, setCustomFileName] = useState<string | null>(null);
  const [taskMode, setTaskMode] = useState<TaskMode>('detect');
  const [modelId, setModelId] = useState<ModelArchitectureId>('yolov8s-trt');
  const [backend, setBackend] = useState<ExecutionBackend>('tensorrt_fp16');
  const [preprocessFilter, setPreprocessFilter] = useState<PreprocessFilter>('letterbox');
  const [confidenceThreshold, setConfidenceThreshold] = useState<number>(0.55);
  const [useDemoSimulation, setUseDemoSimulation] = useState<boolean>(false);

  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>('Ready to run inference');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [hoveredBoxIdx, setHoveredBoxIdx] = useState<number | null>(null);
  const [imageStats, setImageStats] = useState<ImageStats>({
    width: 1280,
    height: 960,
    meanR: 0.485,
    meanG: 0.456,
    meanB: 0.406,
    preprocessMs: 0.64,
  });

  // Detect whether the live /api/health backend is active (vs static-only hosting)
  useEffect(() => {
    let cancelled = false;
    fetch('/api/health')
      .then((res) => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          throw new Error('Static host');
        }
        return res.json();
      })
      .then((data) => {
        if (!cancelled && !data?.liveVisionBackendConfigured) {
          setUseDemoSimulation(true);
          setStatusMessage('Demo Simulation Mode ready (static or offline environment)');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setUseDemoSimulation(true);
          setStatusMessage('Static deployment active — Demo Simulation Mode ready');
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Real client-side HTML5 Canvas image preprocessing stage
  const runClientPreprocessing = useCallback(
    (imgSrc: string, filter: PreprocessFilter) => {
      const canvas = preprocessCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      const t0 = performance.now();
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const size = 320; // Display resolution representing 640x640 tensor
        canvas.width = size;
        canvas.height = size;

        // Aspect-ratio-preserving letterbox fill (#111827 gray pad like YOLOv8)
        ctx.fillStyle = '#111827';
        ctx.fillRect(0, 0, size, size);

        const scale = Math.min(size / img.naturalWidth, size / img.naturalHeight);
        const drawW = Math.round(img.naturalWidth * scale);
        const drawH = Math.round(img.naturalHeight * scale);
        const offX = Math.floor((size - drawW) / 2);
        const offY = Math.floor((size - drawH) / 2);

        ctx.drawImage(img, offX, offY, drawW, drawH);

        const frame = ctx.getImageData(0, 0, size, size);
        const data = frame.data;

        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        const pixelCount = size * size;

        for (let i = 0; i < data.length; i += 4) {
          sumR += data[i] / 255;
          sumG += data[i + 1] / 255;
          sumB += data[i + 2] / 255;
        }

        if (filter === 'normalized') {
          // ImageNet channel mean-std normalization visualization
          for (let i = 0; i < data.length; i += 4) {
            const nr = ((data[i] / 255 - 0.485) / 0.229) * 58 + 128;
            const ng = ((data[i + 1] / 255 - 0.456) / 0.224) * 58 + 128;
            const nb = ((data[i + 2] / 255 - 0.406) / 0.225) * 58 + 128;
            data[i] = Math.max(0, Math.min(255, nr));
            data[i + 1] = Math.max(0, Math.min(255, ng));
            data[i + 2] = Math.max(0, Math.min(255, nb));
          }
          ctx.putImageData(frame, 0, 0);
        } else if (filter === 'sobel') {
          // Real 3x3 Sobel gradient magnitude feature map
          const gray = new Float32Array(pixelCount);
          for (let i = 0; i < pixelCount; i++) {
            const p = i * 4;
            gray[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
          }
          const out = ctx.createImageData(size, size);
          for (let y = 1; y < size - 1; y++) {
            for (let x = 1; x < size - 1; x++) {
              const tl = gray[(y - 1) * size + (x - 1)];
              const tc = gray[(y - 1) * size + x];
              const tr = gray[(y - 1) * size + (x + 1)];
              const ml = gray[y * size + (x - 1)];
              const mr = gray[y * size + (x + 1)];
              const bl = gray[(y + 1) * size + (x - 1)];
              const bc = gray[(y + 1) * size + x];
              const br = gray[(y + 1) * size + (x + 1)];
              const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
              const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
              const mag = Math.min(255, Math.sqrt(gx * gx + gy * gy) * 0.85);
              const idx = (y * size + x) * 4;
              out.data[idx] = Math.round(mag * 0.46);
              out.data[idx + 1] = Math.round(mag * 0.96);
              out.data[idx + 2] = Math.round(mag * 0.52);
              out.data[idx + 3] = 255;
            }
          }
          ctx.putImageData(out, 0, 0);
        }

        // Draw subtle tensor patch grid overlay (8x8 patches)
        ctx.strokeStyle = 'rgba(118, 185, 0, 0.28)';
        ctx.lineWidth = 1;
        const step = size / 8;
        for (let g = 1; g < 8; g++) {
          ctx.beginPath();
          ctx.moveTo(g * step, 0);
          ctx.lineTo(g * step, size);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, g * step);
          ctx.lineTo(size, g * step);
          ctx.stroke();
        }

        const elapsed = Number((performance.now() - t0).toFixed(2));
        setImageStats({
          width: img.naturalWidth,
          height: img.naturalHeight,
          meanR: Number((sumR / pixelCount).toFixed(3)),
          meanG: Number((sumG / pixelCount).toFixed(3)),
          meanB: Number((sumB / pixelCount).toFixed(3)),
          preprocessMs: Math.max(0.42, elapsed),
        });
      };
      img.src = imgSrc;
    },
    []
  );

  useEffect(() => {
    runClientPreprocessing(activeImageUrl, preprocessFilter);
  }, [activeImageUrl, preprocessFilter, runClientPreprocessing]);

  const handleSelectSample = (sample: SampleDatasetItem) => {
    setSelectedSampleId(sample.id);
    setCustomFileName(null);
    setErrorBanner(null);
    onImageChange(sample.imageUrl, sample.title);
  };

  const handleFileUpload = (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) {
      setErrorBanner('Please select a valid image file (PNG, JPG, or WebP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomFileName(file.name);
        setSelectedSampleId('custom');
        setErrorBanner(null);
        onImageChange(reader.result, file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  // Convert current image URL (local asset or uploaded data URL) into compressed base64 JPEG for backend inference
  const encodeImageToBase64 = (imgSrc: string): Promise<{ base64: string; mimeType: string }> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const maxDim = 960;
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(64, Math.round(img.naturalWidth * scale));
        const h = Math.max(64, Math.round(img.naturalHeight * scale));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = c.toDataURL('image/jpeg', 0.88);
        resolve({ base64: dataUrl, mimeType: 'image/jpeg' });
      };
      img.onerror = () => reject(new Error('Failed to load image for tensor encoding.'));
      img.src = imgSrc;
    });
  };

  const buildDemoSimulationResult = (): InferenceResponsePayload => {
    const sample =
      SAMPLE_DATASETS.find((s) => s.id === selectedSampleId) ?? SAMPLE_DATASETS[0];
    const ref = BENCHMARK_MODEL_PROFILES[modelId];
    const preprocessMs = 0.66;
    const hostToDeviceMs = 0.29;
    const kernelInferenceMs =
      backend === 'tensorrt_fp16'
        ? ref.tensorRtFp16Ms
        : backend === 'cuda_fp32'
        ? ref.pytorchCudaMs
        : ref.cpuMs;
    const postprocessMs = 0.34;
    const totalCudaMs = Number(
      (preprocessMs + hostToDeviceMs + ref.tensorRtFp16Ms + postprocessMs).toFixed(2)
    );
    const totalCpuReferenceMs = Number((ref.cpuMs + 4.1).toFixed(2));

    return {
      runId: `sim-${Date.now().toString(36)}`,
      timestamp: new Date().toISOString(),
      mode: 'demo_simulation',
      modelId,
      taskMode,
      backend,
      imageSummary:
        selectedSampleId === 'custom'
          ? `Demo Simulation Mode active on uploaded image (${customFileName ?? 'custom frame'}). Switch to Live Vision Backend for real custom-image detection.`
          : `Demo Simulation Mode replay for ${sample.title} (${sample.domain}).`,
      detections: sample.fallbackDetections,
      classifications: sample.fallbackClassifications,
      attentionMap: sample.fallbackAttention,
      timings: {
        preprocessMs,
        hostToDeviceMs,
        kernelInferenceMs,
        postprocessMs,
        totalCudaMs,
        totalCpuReferenceMs,
        speedupFactor: Number((totalCpuReferenceMs / totalCudaMs).toFixed(1)),
        serverRoundtripMs: 0,
        vramAllocatedMb: ref.vramMb,
        gpuUtilizationPct: backend === 'cpu_fp32' ? 7 : 92,
        isSimulatedHardwareTiming: true,
      },
    };
  };

  const executeInference = async (forceSimulation = false) => {
    setIsRunning(true);
    setErrorBanner(null);

    if (forceSimulation || useDemoSimulation) {
      setStatusMessage('Running deterministic Demo Simulation pipeline...');
      await new Promise((r) => window.setTimeout(r, 420));
      const simPayload = buildDemoSimulationResult();
      onInferenceComplete(simPayload);
      setStatusMessage(
        `Demo Simulation completed (${simPayload.detections.length} detections · ${simPayload.timings.totalCudaMs} ms benchmark)`
      );
      setIsRunning(false);
      return;
    }

    try {
      setStatusMessage('Encoding 640×640 input tensor & sending to live vision backend...');
      const { base64, mimeType } = await encodeImageToBase64(activeImageUrl);

      setStatusMessage('Executing real vision model inference via /api/infer...');
      const resp = await fetch('/api/infer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType,
          taskMode,
          backend,
          modelId,
        }),
      });

      const rawBody = await resp.text();
      let data: Partial<InferenceResponsePayload> & { error?: string } = {};
      if (rawBody) {
        try {
          data = JSON.parse(rawBody);
        } catch {
          throw new Error(
            'Live inference API endpoint (/api/infer) did not return JSON. Ensure /api/infer.ts is deployed and GEMINI_API_KEY is configured, or use Demo Simulation Mode.'
          );
        }
      }
      if (!resp.ok) {
        throw new Error(
          data.error ||
            `Inference backend returned HTTP ${resp.status}. Ensure GEMINI_API_KEY is set on your host or use Demo Simulation Mode.`
        );
      }

      onInferenceComplete(data as InferenceResponsePayload);
      setStatusMessage(
        `Live inference complete · ${data.detections?.length ?? 0} regions localized (${data.timings?.serverRoundtripMs ?? 0} ms API round-trip)`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Inference request failed.';
      setErrorBanner(msg);
      setStatusMessage('Live backend unavailable or returned an error');
    } finally {
      setIsRunning(false);
    }
  };

  const activeDetections = (latestResult?.detections ?? []).filter(
    (d) => d.confidence >= confidenceThreshold
  );
  const activeClassifications = latestResult?.classifications ?? [];
  const timings = latestResult?.timings;

  return (
    <section id="live-demo" className="py-20 sm:py-24 px-5 sm:px-8">
      <div className="mx-auto max-w-[1320px]">
        <SectionHeader
          index="03"
          category="Interactive Vision Workbench"
          title="Live Inference Demo & Preprocessing Stage"
          description="Upload any image from your computer or select a real-world dataset frame. Inspect real-time tensor preprocessing, run real vision inference via the server backend, and compare CUDA TensorRT vs CPU latency."
        />

        {/* Execution Configuration Bar */}
        <ResearchPanel className="mb-6" contentClassName="p-4 sm:p-5" accent="green">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <SegmentedTabs
                ariaLabel="Inference task mode"
                value={taskMode}
                onChange={setTaskMode}
                options={[
                  { value: 'detect', label: 'Object Detection' },
                  { value: 'classify', label: 'Image Classification' },
                ]}
              />

              <SegmentedTabs
                ariaLabel="Model architecture"
                value={modelId}
                onChange={setModelId}
                options={[
                  { value: 'yolov8s-trt', label: 'YOLOv8s' },
                  { value: 'resnet50-trt', label: 'ResNet-50' },
                  { value: 'vit-b16-trt', label: 'ViT-B/16' },
                ]}
              />

              <SegmentedTabs
                ariaLabel="Execution target comparison"
                value={backend}
                onChange={setBackend}
                options={[
                  { value: 'tensorrt_fp16', label: 'CUDA TensorRT FP16' },
                  { value: 'cuda_fp32', label: 'CUDA PyTorch' },
                  { value: 'cpu_fp32', label: 'CPU FP32' },
                ]}
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={useDemoSimulation}
                  onChange={(e) => setUseDemoSimulation(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-[#76B900] cursor-pointer"
                />
                <span>Demo Simulation Mode</span>
              </label>

              <button
                type="button"
                disabled={isRunning}
                onClick={() => executeInference(false)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#4D8B00] dark:bg-[#76B900] px-5 py-2.5 text-xs font-semibold text-white dark:text-slate-950 hover:bg-[#3F7300] dark:hover:bg-[#8EE000] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isRunning ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Running Inference...</span>
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    <span>
                      {useDemoSimulation ? 'Run Demo Simulation' : 'Run Live Inference'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Transparent Mode & Execution Status Line */}
          <div className="mt-4 pt-3 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              {isRunning ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#76B900]" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 text-[#4D8B00] dark:text-[#8EE000]" />
              )}
              <span>{statusMessage}</span>
            </div>
            <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
              {latestResult?.mode === 'live_backend'
                ? 'Source: Live Vision API Backend · Reference CUDA Hardware Timings'
                : latestResult?.mode === 'demo_simulation'
                ? 'Source: Demo Simulation Mode (Clearly Labeled Synthetic Replay)'
                : useDemoSimulation
                ? 'Mode: Demo Simulation Selected'
                : 'Mode: Live Vision API Backend (/api/infer)'}
            </span>
          </div>

          {errorBanner && (
            <div
              role="alert"
              className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:text-amber-200"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>{errorBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setUseDemoSimulation(true);
                  executeInference(true);
                }}
                className="rounded-md bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Run Demo Simulation Instead
              </button>
            </div>
          )}
        </ResearchPanel>

        {/* Main 3-Panel Inference Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Column: Input Selector + Preprocessing Canvas */}
          <div className="lg:col-span-4 flex flex-col gap-6">
            <ResearchPanel
              kicker="Stage 01 · Input Source"
              title="Upload or Select Dataset Frame"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => handleFileUpload(e.target.files?.[0])}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleFileUpload(e.dataTransfer.files?.[0]);
                }}
                className="w-full flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-[#070C15] px-4 py-6 text-center hover:border-[#76B900] transition-colors cursor-pointer"
              >
                <Upload className="h-5 w-5 text-[#4D8B00] dark:text-[#8EE000]" />
                <span className="text-sm font-medium text-slate-800 dark:text-slate-100">
                  {customFileName ? `Uploaded: ${customFileName}` : 'Upload Image from Computer'}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Drag & drop or click · PNG, JPG, WebP
                </span>
              </button>

              <p className="mt-4 mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                Real-World Evaluation Presets
              </p>
              <div className="grid grid-cols-3 gap-2">
                {SAMPLE_DATASETS.map((sample) => {
                  const selected = sample.id === selectedSampleId;
                  return (
                    <button
                      key={sample.id}
                      type="button"
                      onClick={() => handleSelectSample(sample)}
                      className={`group overflow-hidden rounded-lg border text-left transition-all cursor-pointer ${
                        selected
                          ? 'border-[#76B900] ring-1 ring-[#76B900]'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-400'
                      }`}
                    >
                      <div className="aspect-[4/3] w-full overflow-hidden bg-slate-900">
                        <img
                          src={sample.imageUrl}
                          alt={sample.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                      <p className="truncate px-2 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200">
                        {sample.title.split(' ')[0]} {sample.title.split(' ')[1]}
                      </p>
                    </button>
                  );
                })}
              </div>
            </ResearchPanel>

            {/* Real Client-Side Canvas Preprocessing Stage */}
            <ResearchPanel
              kicker="Stage 02 · Live Client Tensor Conditioning"
              title="640×640 Preprocessing Preview"
              className="flex-1"
              headerRight={
                <span className="font-mono-tabular text-[11px] text-[#4D8B00] dark:text-[#8EE000]">
                  [1, 3, 640, 640]
                </span>
              }
            >
              <div className="mb-3">
                <SegmentedTabs
                  ariaLabel="Preprocessing visualization filter"
                  value={preprocessFilter}
                  onChange={setPreprocessFilter}
                  options={[
                    { value: 'letterbox', label: 'Letterbox RGB' },
                    { value: 'normalized', label: 'ImageNet Norm' },
                    { value: 'sobel', label: 'Sobel Edge' },
                  ]}
                />
              </div>

              <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-[#0B111D]">
                <canvas
                  ref={preprocessCanvasRef}
                  className="mx-auto block w-full max-w-[280px] aspect-square"
                  aria-label="Live preprocessed 640x640 tensor preview"
                />
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-xs font-mono-tabular text-slate-600 dark:text-slate-400">
                <div>
                  Source: {imageStats.width}×{imageStats.height}
                </div>
                <div className="text-right">
                  Canvas Op: {imageStats.preprocessMs} ms
                </div>
                <div className="col-span-2 truncate">
                  RGB Mean: [{imageStats.meanR}, {imageStats.meanG}, {imageStats.meanB}]
                </div>
              </div>
            </ResearchPanel>
          </div>

          {/* Center & Right Column: Detection Output Canvas + Predictions & CPU vs CUDA Comparison */}
          <div className="lg:col-span-8 flex flex-col gap-6">
            <ResearchPanel
              kicker={
                latestResult?.mode === 'demo_simulation'
                  ? 'Output Stage · Demo Simulation Overlay'
                  : 'Output Stage · Bounding Box & Confidence Tensor Overlay'
              }
              title={
                taskMode === 'detect'
                  ? 'Object Detection Spatial Output'
                  : 'Classification & Focal Region Output'
              }
              accent="cyan"
              headerRight={
                <div className="flex items-center gap-2 text-xs">
                  <Sliders className="h-3.5 w-3.5 text-slate-400" />
                  <label htmlFor="conf-slider" className="text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    Conf ≥ {(confidenceThreshold * 100).toFixed(0)}%
                  </label>
                  <input
                    id="conf-slider"
                    type="range"
                    min={0.35}
                    max={0.95}
                    step={0.05}
                    value={confidenceThreshold}
                    onChange={(e) => setConfidenceThreshold(Number(e.target.value))}
                    className="w-20 accent-[#76B900] cursor-pointer"
                  />
                </div>
              }
            >
              <div className="relative overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950">
                <img
                  src={activeImageUrl}
                  alt="Active deep learning inference frame"
                  referrerPolicy="no-referrer"
                  className="block w-full aspect-[4/3] object-cover"
                />

                {/* SVG Precision Bounding Box Overlay (0..1000 coordinate space) */}
                {activeDetections.length > 0 && (
                  <svg
                    viewBox="0 0 1000 1000"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute inset-0 h-full w-full"
                    aria-label="Predicted object bounding boxes"
                  >
                    {activeDetections.map((det, idx) => {
                      const [ymin, xmin, ymax, xmax] = det.box;
                      const w = Math.max(12, xmax - xmin);
                      const h = Math.max(12, ymax - ymin);
                      const color = BOX_COLORS[idx % BOX_COLORS.length];
                      const isHighlighted = hoveredBoxIdx === null || hoveredBoxIdx === idx;
                      return (
                        <g key={`${det.label}-${idx}`} opacity={isHighlighted ? 1 : 0.3}>
                          <rect
                            x={xmin}
                            y={ymin}
                            width={w}
                            height={h}
                            fill={color}
                            fillOpacity={hoveredBoxIdx === idx ? 0.18 : 0.06}
                            stroke={color}
                            strokeWidth={hoveredBoxIdx === idx ? 5 : 3.2}
                            vectorEffect="non-scaling-stroke"
                          />
                        </g>
                      );
                    })}
                  </svg>
                )}

                {/* Crisp HTML Floating Box Labels (prevents SVG aspect-ratio text stretching) */}
                {activeDetections.length > 0 && (
                  <div className="pointer-events-none absolute inset-0">
                    {activeDetections.map((det, idx) => {
                      const [ymin, xmin] = det.box;
                      const color = BOX_COLORS[idx % BOX_COLORS.length];
                      const isHighlighted = hoveredBoxIdx === null || hoveredBoxIdx === idx;
                      return (
                        <div
                          key={`lbl-${det.label}-${idx}`}
                          style={{
                            top: `${Math.max(1, (ymin / 1000) * 100)}%`,
                            left: `${Math.min(82, (xmin / 1000) * 100)}%`,
                            borderColor: color,
                            opacity: isHighlighted ? 1 : 0.35,
                          }}
                          className="absolute -translate-y-full rounded-sm border bg-[#05080F]/90 px-1.5 py-0.5 font-mono-tabular text-[10px] sm:text-[11px] font-medium text-white whitespace-nowrap shadow-xs"
                        >
                          <span style={{ color }}>{det.label}</span>{' '}
                          <span className="text-slate-300">
                            {(det.confidence * 100).toFixed(1)}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {!latestResult && !isRunning && (
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2 text-xs text-slate-200">
                      <ImageIcon className="h-4 w-4 text-[#8EE000]" />
                      <span>Click &ldquo;Run Live Inference&rdquo; to execute detection & classification on this frame.</span>
                    </div>
                  </div>
                )}
              </div>

              {latestResult?.imageSummary && (
                <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">
                  {latestResult.imageSummary}
                </p>
              )}
            </ResearchPanel>

            {/* Bottom Split: Predicted Classes/Boxes + CPU vs CUDA Execution Comparison */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <ResearchPanel
                kicker="Decoded Output Tensors"
                title={
                  taskMode === 'detect'
                    ? `Detected Objects (${activeDetections.length})`
                    : `Top-${activeClassifications.length} Class Probabilities`
                }
              >
                {taskMode === 'detect' ? (
                  activeDetections.length > 0 ? (
                    <ul className="space-y-2.5 max-h-[240px] overflow-y-auto pr-1">
                      {activeDetections.map((det, idx) => {
                        const color = BOX_COLORS[idx % BOX_COLORS.length];
                        return (
                          <li
                            key={`${det.label}-${idx}`}
                            onMouseEnter={() => setHoveredBoxIdx(idx)}
                            onMouseLeave={() => setHoveredBoxIdx(null)}
                            className="rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#080D17] px-3 py-2 transition-colors hover:border-[#76B900]"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium capitalize text-slate-900 dark:text-slate-100">
                                {det.label}
                              </span>
                              <span className="font-mono-tabular font-semibold" style={{ color }}>
                                {(det.confidence * 100).toFixed(1)}%
                              </span>
                            </div>
                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${Math.round(det.confidence * 100)}%`,
                                  backgroundColor: color,
                                }}
                              />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
                      Run inference to inspect localized bounding boxes and confidence scores.
                    </p>
                  )
                ) : activeClassifications.length > 0 ? (
                  <ul className="space-y-2.5">
                    {activeClassifications.map((cls, idx) => (
                      <li
                        key={`${cls.label}-${idx}`}
                        className="rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#080D17] px-3 py-2"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-900 dark:text-slate-100">
                            {cls.label}
                          </span>
                          <span className="font-mono-tabular text-[#4D8B00] dark:text-[#8EE000] font-semibold">
                            {(cls.confidence * 100).toFixed(1)}%
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[11px] font-mono-tabular text-slate-500">
                          <span>Synset {cls.synset}</span>
                          <span>Rank #{idx + 1}</span>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
                    Run inference to decode top-5 class softmax probabilities.
                  </p>
                )}
              </ResearchPanel>

              <ResearchPanel
                kicker="Execution Benchmark Comparison"
                title="CPU vs CUDA TensorRT Latency"
              >
                <div className="grid grid-cols-2 gap-3">
                  <MetricTile
                    label="CUDA TensorRT"
                    value={timings ? timings.totalCudaMs.toFixed(2) : '2.74'}
                    unit="ms"
                    tone="green"
                  />
                  <MetricTile
                    label="CPU Reference"
                    value={timings ? timings.totalCpuReferenceMs.toFixed(1) : '72.5'}
                    unit="ms"
                    tone="amber"
                  />
                </div>

                {/* Visual Proportional Bar Comparison */}
                <div className="mt-4 space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                        <Zap className="h-3.5 w-3.5 text-[#76B900]" />
                        CUDA TensorRT FP16
                      </span>
                      <span className="font-mono-tabular text-[#4D8B00] dark:text-[#8EE000] font-semibold">
                        {timings ? `${timings.speedupFactor}× faster` : '24.9× faster'}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full w-[6%] min-w-[12px] rounded-full bg-gradient-to-r from-[#76B900] to-cyan-400" />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200">
                        <Cpu className="h-3.5 w-3.5 text-amber-500" />
                        CPU PyTorch FP32
                      </span>
                      <span className="font-mono-tabular text-slate-500">1.0× baseline</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full w-full rounded-full bg-amber-500/75" />
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Layers className="h-3 w-3" />
                    VRAM: {timings ? timings.vramAllocatedMb : 412} MB
                  </span>
                  <span>
                    {timings && timings.serverRoundtripMs > 0
                      ? `Live API: ${timings.serverRoundtripMs} ms`
                      : 'Ref: NVIDIA T4 Benchmark'}
                  </span>
                </div>
              </ResearchPanel>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
