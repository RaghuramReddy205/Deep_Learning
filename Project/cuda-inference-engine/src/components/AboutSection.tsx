import React, { useState } from 'react';
import { ASSET_PATHS } from '../data/projectData';
import { MetricTile, ResearchPanel, SectionHeader } from './ui/ResearchPanel';

const CORE_PILLARS = [
  {
    title: 'Zero-Copy Pinned Host I/O',
    detail: 'Page-locked DMA buffers overlap frame decoding with GPU kernel execution across asynchronous CUDA streams.',
  },
  {
    title: 'ONNX Static Graph Folding',
    detail: 'Dynamic PyTorch models are lowered to Opset-17 IR, folding constants and removing redundant transposes.',
  },
  {
    title: 'TensorRT FP16 / INT8 Fusion',
    detail: 'Conv + BatchNorm + SiLU layers fuse into single Tensor Core kernels to minimize HBM global memory traffic.',
  },
  {
    title: 'Verified Accuracy Parity',
    detail: 'Quantized engines preserve >99% of FP32 mAP@50 accuracy while cutting single-frame inference latency by up to 25x.',
  },
];

export const AboutSection: React.FC = () => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <section id="about" className="relative py-20 sm:py-24 px-5 sm:px-8">
      <div className="mx-auto max-w-[1320px]">
        <SectionHeader
          index="01"
          category="Project Overview"
          title="Engineered for Sub-3ms Deep Learning Inference"
          description="From raw RGB image ingestion to hardware-compiled TensorRT execution plans, every stage eliminates memory bottlenecks and maximizes GPU Streaming Multiprocessor occupancy."
        />

        {/* Balanced 2-column split (items-stretch) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <ResearchPanel
            className="lg:col-span-7 flex flex-col justify-between"
            kicker="Architecture Summary · Deep Learning Systems"
            title="End-to-End GPU Acceleration Pipeline"
            accent="green"
          >
            <p className="text-base leading-relaxed text-slate-700 dark:text-slate-300">
              This project develops an end-to-end deep learning inference pipeline
              that uses NVIDIA CUDA GPU acceleration to execute trained deep
              learning models efficiently. It integrates image preprocessing, model
              execution, GPU acceleration, ONNX conversion and TensorRT optimization
              to reduce inference latency and improve computational performance.
            </p>

            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 pt-6 border-t border-slate-200/80 dark:border-slate-800/80">
              {CORE_PILLARS.map((pillar) => (
                <div key={pillar.title}>
                  <h4 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {pillar.title}
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {pillar.detail}
                  </p>
                </div>
              ))}
            </div>
          </ResearchPanel>

          <ResearchPanel
            className="lg:col-span-5"
            contentClassName="p-0 h-full flex flex-col"
            accent="cyan"
          >
            <div className="relative flex-1 min-h-[260px] overflow-hidden bg-slate-900">
              {!imgFailed ? (
                <img
                  src={ASSET_PATHS.gpuDieMacro}
                  alt="Macro studio view of an AI GPU silicon die with micro-circuit traces and heatsink fins"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="h-full w-full object-cover transition-transform duration-500 hover:scale-[1.03]"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0A1424] to-[#0E241E] p-6 text-center">
                  <p className="font-display text-sm text-slate-300">
                    GPU Silicon Interposer Architecture
                  </p>
                </div>
              )}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-5">
                <p className="text-xs font-medium text-[#8EE000]">
                  Tensor Core Silicon Target
                </p>
                <p className="mt-0.5 text-sm font-medium text-white">
                  SIMD / SIMT Parallel Compute Architecture with Dedicated FP16 Matrix Units
                </p>
              </div>
            </div>
          </ResearchPanel>
        </div>

        {/* Full-width 4-column quantitative proof strip directly below split */}
        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricTile
            label="TensorRT FP16 Speedup"
            value="24.9×"
            unit="vs CPU"
            delta="68.4 ms CPU → 2.74 ms GPU"
            tone="green"
          />
          <MetricTile
            label="Operator Graph Folding"
            value="60.8%"
            unit="fewer ops"
            delta="418 PyTorch ops → 164 ONNX IR"
            tone="cyan"
          />
          <MetricTile
            label="Peak Throughput (Batch 16)"
            value="694"
            unit="FPS"
            delta="YOLOv8s 640×640 FP16 Engine"
            tone="green"
          />
          <MetricTile
            label="FP16 Accuracy Retention"
            value="99.84%"
            unit="mAP@50"
            delta="0.618 FP32 → 0.617 FP16"
            tone="neutral"
          />
        </div>
      </div>
    </section>
  );
};
