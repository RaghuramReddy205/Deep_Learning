export type TaskMode = 'detect' | 'classify';

export type ExecutionBackend = 'tensorrt_fp16' | 'cuda_fp32' | 'cpu_fp32';

export type ModelArchitectureId = 'yolov8s-trt' | 'resnet50-trt' | 'vit-b16-trt';

export interface BoundingBoxPrediction {
  label: string;
  confidence: number; // 0 to 1
  box: [number, number, number, number]; // [ymin, xmin, ymax, xmax] normalized 0..1000
  classId: number;
}

export interface ClassPrediction {
  label: string;
  confidence: number; // 0 to 1
  synset: string;
}

export interface AttentionHeadMatrix {
  headName: string;
  layer: number;
  weights: number[][]; // 8x8 normalized 0..1
  peakPatch: [number, number];
}

export interface InferenceTimings {
  preprocessMs: number;
  hostToDeviceMs: number;
  kernelInferenceMs: number;
  postprocessMs: number;
  totalCudaMs: number;
  totalCpuReferenceMs: number;
  speedupFactor: number;
  serverRoundtripMs: number;
  vramAllocatedMb: number;
  gpuUtilizationPct: number;
  isSimulatedHardwareTiming: boolean;
}

export interface InferenceResponsePayload {
  runId: string;
  timestamp: string;
  mode: 'live_backend' | 'demo_simulation';
  modelId: ModelArchitectureId;
  taskMode: TaskMode;
  backend: ExecutionBackend;
  imageSummary: string;
  detections: BoundingBoxPrediction[];
  classifications: ClassPrediction[];
  attentionMap: number[][]; // 8x8 spatial attention map
  timings: InferenceTimings;
}

export interface TrainingLogEntry {
  id: string;
  timestamp: string;
  stage: 'TRAINING' | 'ONNX_EXPORT' | 'TENSORRT_BUILD' | 'INFERENCE';
  epoch?: number;
  model: string;
  loss?: number;
  mAP50?: number;
  top1Acc?: number;
  latencyMs: number;
  vramMb: number;
  device: string;
  status: 'COMPLETED' | 'OPTIMIZED' | 'VERIFIED';
  notes: string;
}

export interface PipelineStageSpec {
  id: string;
  index: number;
  title: string;
  shortLabel: string;
  category: string;
  tensorShape: string;
  precision: string;
  latencyMs: number;
  memoryFootprint: string;
  description: string;
  optimizationDetails: string;
  cudaKernels: string[];
  accentColor: string;
}

export interface SampleDatasetItem {
  id: string;
  title: string;
  domain: string;
  imageUrl: string;
  resolution: string;
  description: string;
  fallbackDetections: BoundingBoxPrediction[];
  fallbackClassifications: ClassPrediction[];
  fallbackAttention: number[][];
}
