import React from 'react';
import { ArrowUp, Moon, Sun } from 'lucide-react';
import { TECHNOLOGIES } from '../data/projectData';

interface FooterProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onNavigate: (sectionId: string) => void;
}

export const Footer: React.FC<FooterProps> = ({
  isDark,
  onToggleTheme,
  onNavigate,
}) => {
  return (
    <footer className="relative overflow-hidden border-t border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#05080F]">
      {/* Subtle futuristic SVG circuit background */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.07] dark:opacity-[0.14]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            id="footer-circuit"
            width="96"
            height="96"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 0 48 H 32 L 48 32 H 96 M 48 0 V 32 M 64 96 V 64 L 80 48"
              fill="none"
              stroke="#76B900"
              strokeWidth="1"
            />
            <circle cx="48" cy="32" r="2.5" fill="#06B6D4" />
            <circle cx="80" cy="48" r="2" fill="#76B900" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#footer-circuit)" />
      </svg>

      <div className="relative z-10 mx-auto max-w-[1320px] px-5 py-14 sm:px-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-6">
            <h2 className="font-display text-xl font-bold tracking-tight text-slate-950 dark:text-white">
              End-to-End CUDA-Optimised Deep Learning Inference Engine
            </h2>
            <p className="mt-3 max-w-xl text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Academic deep learning systems research project demonstrating
              high-throughput GPU acceleration from raw image ingestion through
              PyTorch training, ONNX graph simplification, CUDA/cuDNN compute,
              and TensorRT FP16/INT8 optimization.
            </p>
            <p className="mt-4 text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
              {TECHNOLOGIES.map((t) => t.name).join(' · ')}
            </p>
          </div>

          <div className="md:col-span-3">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-3">
              Research Sections
            </h3>
            <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
              {[
                { id: 'about', label: 'Project Overview' },
                { id: 'architecture', label: '3D Pipeline Architecture' },
                { id: 'live-demo', label: 'Live Inference Demo' },
                { id: 'attention', label: 'Attention Tensor Graph' },
                { id: 'dashboard', label: 'GPU Performance & Logs' },
                { id: 'workflow', label: '9-Stage Workflow' },
                { id: 'results', label: 'Experimental Results' },
              ].map((link) => (
                <li key={link.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate(link.id)}
                    className="hover:text-[#4D8B00] dark:hover:text-[#8EE000] transition-colors cursor-pointer"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3 flex flex-col justify-between gap-4">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white mb-3">
                Display Controls
              </h3>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B111D] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#76B900] transition-colors cursor-pointer"
                >
                  {isDark ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5" />}
                  <span>{isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('hero')}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B111D] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#76B900] transition-colors cursor-pointer"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                  <span>Back to Top</span>
                </button>
              </div>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-500">
              University Deep Learning Engineering Submission · 2026
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
};
