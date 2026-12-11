import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

interface VercelReq {
  method?: string;
  body?: Record<string, unknown> | string;
}

interface VercelRes {
  status: (code: number) => { json: (data: unknown) => void };
}

const MODEL_BENCHMARKS: Record<
  string,
  {
    cpuMs: number;
    cudaFp32Ms: number;
    trtFp16Ms: number;
    vramMb: number;
  }
> = {
  'yolov8s-trt': { cpuMs: 68.4, cudaFp32Ms: 11.2, trtFp16Ms: 2.74, vramMb: 412 },
  'resnet50-trt': { cpuMs: 42.1, cudaFp32Ms: 5.4, trtFp16Ms: 1.38, vramMb: 286 },
  'vit-b16-trt': { cpuMs: 146.8, cudaFp32Ms: 16.9, trtFp16Ms: 4.12, vramMb: 794 },
};

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed. Use POST /api/infer.' });
    return;
  }

  const startedAt = performance.now();

  try {
    const parsedBody =
      typeof req.body === 'string'
        ? (JSON.parse(req.body || '{}') as Record<string, unknown>)
        : (req.body ?? {});

    const imageBase64 = parsedBody.imageBase64;
    const mimeType = String(parsedBody.mimeType || 'image/jpeg');
    const taskMode = String(parsedBody.taskMode || 'detect');
    const backend = String(parsedBody.backend || 'tensorrt_fp16');
    const modelId = String(parsedBody.modelId || 'yolov8s-trt');

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      res.status(400).json({ error: 'Missing imageBase64 payload for inference.' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured in Vercel Environment Variables. Add GEMINI_API_KEY in Vercel Settings -> Environment Variables and redeploy, or use Demo Simulation Mode.',
        code: 'BACKEND_UNCONFIGURED',
      });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const cleanBase64 = imageBase64.includes(',')
      ? imageBase64.split(',')[1]
      : imageBase64;

    const prompt =
      taskMode === 'detect'
        ? 'Perform precise computer vision object detection and top-5 scene/object classification on this image. Return up to 8 distinct salient objects with accurate tight bounding boxes using normalized integer coordinates [ymin, xmin, ymax, xmax] scaled from 0 to 1000, confidence scores from 0.50 to 0.99, and an 8x8 spatial attention weight matrix (values 0.05 to 1.0) highlighting where a vision transformer/detector focuses most strongly across the 8x8 grid of the image.'
        : 'Perform precise computer vision top-5 image classification and also localize up to 4 primary focal regions on this image. Return top-5 class labels with calibrated confidence scores (0.0 to 1.0) and synthetic ImageNet-style synset IDs, up to 4 bounding boxes [ymin, xmin, ymax, xmax] in 0..1000 coordinates, and an 8x8 spatial attention weight matrix (0.05 to 1.0) reflecting neural network focus across the 8x8 spatial grid.';

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: cleanBase64,
            },
          },
          { text: prompt },
        ],
      },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            imageSummary: {
              type: Type.STRING,
              description: 'Concise 1-sentence technical vision summary of the scene.',
            },
            detections: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  confidence: { type: Type.NUMBER },
                  box: {
                    type: Type.ARRAY,
                    items: { type: Type.INTEGER },
                    description: '[ymin, xmin, ymax, xmax] in 0..1000 coordinates',
                  },
                  classId: { type: Type.INTEGER },
                },
                required: ['label', 'confidence', 'box', 'classId'],
              },
            },
            classifications: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  confidence: { type: Type.NUMBER },
                  synset: { type: Type.STRING },
                },
                required: ['label', 'confidence', 'synset'],
              },
            },
            attentionMap: {
              type: Type.ARRAY,
              description: '8 rows of 8 numbers between 0.05 and 1.0',
              items: {
                type: Type.ARRAY,
                items: { type: Type.NUMBER },
              },
            },
          },
          required: ['imageSummary', 'detections', 'classifications', 'attentionMap'],
        },
      },
    });

    const serverRoundtripMs = Math.round(performance.now() - startedAt);
    const rawText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawText);

    const safeDetections = Array.isArray(parsed.detections)
      ? parsed.detections
          .filter((d: { box?: unknown[] }) => Array.isArray(d.box) && d.box.length === 4)
          .slice(0, 10)
          .map(
            (
              d: { label: string; confidence: number; box: number[]; classId?: number },
              idx: number
            ) => ({
              label: String(d.label || 'object').toLowerCase(),
              confidence: Math.min(0.995, Math.max(0.35, Number(d.confidence) || 0.85)),
              box: [
                Math.max(0, Math.min(1000, Math.round(Number(d.box[0]) || 0))),
                Math.max(0, Math.min(1000, Math.round(Number(d.box[1]) || 0))),
                Math.max(0, Math.min(1000, Math.round(Number(d.box[2]) || 500))),
                Math.max(0, Math.min(1000, Math.round(Number(d.box[3]) || 500))),
              ] as [number, number, number, number],
              classId: Number.isFinite(d.classId) ? Number(d.classId) : idx + 1,
            })
          )
      : [];

    const safeClassifications = Array.isArray(parsed.classifications)
      ? parsed.classifications
          .slice(0, 5)
          .map(
            (c: { label: string; confidence: number; synset?: string }, idx: number) => ({
              label: String(c.label || `Class ${idx + 1}`),
              confidence: Math.min(0.999, Math.max(0.05, Number(c.confidence) || 0.7)),
              synset: String(c.synset || `n0${2100000 + idx * 14321}`),
            })
          )
      : [];

    const rawAttn = Array.isArray(parsed.attentionMap) ? parsed.attentionMap : [];
    const safeAttention: number[][] = Array.from({ length: 8 }, (_, r) =>
      Array.from({ length: 8 }, (_, c) => {
        const val = Number(rawAttn?.[r]?.[c]);
        return Number.isFinite(val) ? Math.max(0.04, Math.min(1, val)) : 0.15;
      })
    );

    const ref = MODEL_BENCHMARKS[modelId] ?? MODEL_BENCHMARKS['yolov8s-trt'];
    const jitter = 0.96 + (serverRoundtripMs % 9) * 0.01;
    const preprocessMs = Number((0.64 * jitter).toFixed(2));
    const hostToDeviceMs = Number((0.28 * jitter).toFixed(2));
    const kernelInferenceMs =
      backend === 'tensorrt_fp16'
        ? Number((ref.trtFp16Ms * jitter).toFixed(2))
        : backend === 'cuda_fp32'
        ? Number((ref.cudaFp32Ms * jitter).toFixed(2))
        : Number((ref.cpuMs * jitter).toFixed(2));
    const postprocessMs = Number((0.32 * jitter).toFixed(2));
    const totalCudaMs = Number(
      (preprocessMs + hostToDeviceMs + ref.trtFp16Ms * jitter + postprocessMs).toFixed(2)
    );
    const totalCpuReferenceMs = Number((ref.cpuMs * jitter + 4.1).toFixed(2));
    const speedupFactor = Number((totalCpuReferenceMs / totalCudaMs).toFixed(1));

    res.status(200).json({
      runId: `run-${Date.now().toString(36)}`,
      timestamp: new Date().toISOString(),
      mode: 'live_backend',
      modelId,
      taskMode,
      backend,
      imageSummary: String(parsed.imageSummary || 'Vision tensor decoded successfully.'),
      detections: safeDetections,
      classifications: safeClassifications,
      attentionMap: safeAttention,
      timings: {
        preprocessMs,
        hostToDeviceMs,
        kernelInferenceMs,
        postprocessMs,
        totalCudaMs,
        totalCpuReferenceMs,
        speedupFactor,
        serverRoundtripMs,
        vramAllocatedMb: ref.vramMb,
        gpuUtilizationPct: backend === 'cpu_fp32' ? 6 : 91,
        isSimulatedHardwareTiming: true,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected vision backend error.';
    console.error('[/api/infer] Vercel function error:', err);
    res.status(502).json({
      error: `Live vision backend request failed: ${message}`,
      code: 'INFERENCE_API_ERROR',
    });
  }
}
