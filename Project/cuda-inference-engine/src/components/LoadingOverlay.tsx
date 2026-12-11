import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Cpu } from 'lucide-react';

interface LoadingOverlayProps {
  onComplete: () => void;
}

const INIT_STAGES = [
  { pct: 28, label: 'Allocating CUDA pinned memory buffers' },
  { pct: 62, label: 'Compiling TensorRT FP16 execution graph' },
  { pct: 88, label: 'Initializing 3D hardware shaders & pipelines' },
  { pct: 100, label: 'Inference engine ready' },
];

export const LoadingOverlay: React.FC<LoadingOverlayProps> = ({ onComplete }) => {
  const [stageIdx, setStageIdx] = useState(0);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setVisible(false);
      onComplete();
      return;
    }

    const timers = [
      window.setTimeout(() => setStageIdx(1), 280),
      window.setTimeout(() => setStageIdx(2), 620),
      window.setTimeout(() => setStageIdx(3), 960),
      window.setTimeout(() => {
        setVisible(false);
        onComplete();
      }, 1250),
    ];

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [onComplete]);

  const current = INIT_STAGES[stageIdx] ?? INIT_STAGES[0];

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#05080F] text-slate-100 px-6"
          role="status"
          aria-live="polite"
        >
          <div className="w-full max-w-md">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#76B900]/40 bg-[#76B900]/10 text-[#8EE000]">
                  <Cpu className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-display text-base font-semibold tracking-tight text-white">
                    CUDA Inference Engine
                  </p>
                  <p className="text-xs text-slate-400">
                    GPU Hardware Initialization
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setVisible(false);
                  onComplete();
                }}
                className="text-xs font-medium text-slate-400 hover:text-white transition-colors px-2 py-1 cursor-pointer"
              >
                Skip
              </button>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <motion.div
                className="h-full bg-gradient-to-r from-[#76B900] via-[#8EE000] to-cyan-400"
                initial={{ width: '8%' }}
                animate={{ width: `${current.pct}%` }}
                transition={{ duration: 0.25, ease: 'easeOut' }}
              />
            </div>

            <div className="mt-3 flex items-center justify-between text-xs">
              <span className="text-slate-300">{current.label}</span>
              <span className="font-mono-tabular text-[#8EE000] font-medium">
                {current.pct}%
              </span>
            </div>

            <div className="mt-6 grid grid-cols-4 gap-2">
              {['CUDA 12', 'cuDNN 9', 'ONNX 17', 'TensorRT'].map((item, i) => (
                <div
                  key={item}
                  className={`rounded-md border px-2.5 py-2 text-center font-mono-tabular text-[11px] transition-colors duration-200 ${
                    i <= stageIdx
                      ? 'border-[#76B900]/45 bg-[#76B900]/10 text-[#8EE000]'
                      : 'border-slate-800 bg-slate-900/60 text-slate-500'
                  }`}
                >
                  {item}
                </div>
              ))}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
