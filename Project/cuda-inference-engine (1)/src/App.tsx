import React, { useCallback, useEffect, useState } from 'react';
import { ArrowUp, Moon, Sun } from 'lucide-react';
import {
  BENCHMARK_MODEL_PROFILES,
  INITIAL_TRAINING_LOGS,
  SAMPLE_DATASETS,
} from './data/projectData';
import type {
  InferenceResponsePayload,
  TrainingLogEntry,
} from './types/inference';
import { LoadingOverlay } from './components/LoadingOverlay';
import { Navbar } from './components/Navbar';
import { HeroGpuScene } from './components/HeroGpuScene';
import { AboutSection } from './components/AboutSection';
import { Architecture3DScene } from './components/Architecture3DScene';
import { LiveInferenceDemo } from './components/LiveInferenceDemo';
import { TensorAttentionVisualizer } from './components/TensorAttentionVisualizer';
import { GpuDashboard } from './components/GpuDashboard';
import { TechnologiesSection } from './components/TechnologiesSection';
import { WorkflowTimeline } from './components/WorkflowTimeline';
import { ResultsSection } from './components/ResultsSection';
import { Footer } from './components/Footer';

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const saved = window.localStorage.getItem('cuda-engine-theme');
    return saved ? saved === 'dark' : true;
  });

  const [bootFinished, setBootFinished] = useState(false);
  const [activeImageUrl, setActiveImageUrl] = useState<string>(
    SAMPLE_DATASETS[0].imageUrl
  );
  const [activeImageLabel, setActiveImageLabel] = useState<string>(
    SAMPLE_DATASETS[0].title
  );
  const [latestResult, setLatestResult] =
    useState<InferenceResponsePayload | null>(null);
  const [logs, setLogs] = useState<TrainingLogEntry[]>(INITIAL_TRAINING_LOGS);
  const [showFloatingTools, setShowFloatingTools] = useState(false);

  // Sync .dark class on <html> for Tailwind v4 @custom-variant dark
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('cuda-engine-theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  // Show discreet floating utility buttons once scrolled past hero
  useEffect(() => {
    const onScroll = () => {
      setShowFloatingTools(window.scrollY > 420);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleToggleTheme = useCallback(() => {
    setIsDark((prev) => !prev);
  }, []);

  const handleNavigate = useCallback((sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const handleImageChange = useCallback((url: string, label: string) => {
    setActiveImageUrl(url);
    setActiveImageLabel(label);
  }, []);

  const handleInferenceComplete = useCallback(
    (result: InferenceResponsePayload) => {
      setLatestResult(result);
      const profile = BENCHMARK_MODEL_PROFILES[result.modelId];
      const newEntry: TrainingLogEntry = {
        id: result.runId,
        timestamp: result.timestamp,
        stage: 'INFERENCE',
        model: `${profile.name} (${result.taskMode})`,
        latencyMs: result.timings.totalCudaMs,
        vramMb: result.timings.vramAllocatedMb,
        device:
          result.mode === 'live_backend'
            ? `Live Vision API (${result.timings.serverRoundtripMs} ms) + Ref CUDA`
            : 'Demo Simulation Replay',
        status: 'VERIFIED',
        notes: `${activeImageLabel}: ${result.detections.length} objects localized; top class "${
          result.classifications[0]?.label ?? 'N/A'
        }"`,
      };
      setLogs((prev) => [newEntry, ...prev]);
    },
    [activeImageLabel]
  );

  return (
    <div className="min-h-screen bg-[#F6F8FB] dark:bg-[#05080F] text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {!bootFinished && (
        <LoadingOverlay onComplete={() => setBootFinished(true)} />
      )}

      <Navbar onNavigate={handleNavigate} />

      <main className="relative bg-circuit-grid">
        <HeroGpuScene
          isDark={isDark}
          onToggleTheme={handleToggleTheme}
          onNavigate={handleNavigate}
        />

        <AboutSection />

        <Architecture3DScene isDark={isDark} />

        <LiveInferenceDemo
          activeImageUrl={activeImageUrl}
          onImageChange={handleImageChange}
          latestResult={latestResult}
          onInferenceComplete={handleInferenceComplete}
        />

        <TensorAttentionVisualizer
          isDark={isDark}
          activeImageUrl={activeImageUrl}
          latestResult={latestResult}
        />

        <GpuDashboard
          isDark={isDark}
          latestResult={latestResult}
          logs={logs}
        />

        <TechnologiesSection />

        <WorkflowTimeline />

        <ResultsSection
          isDark={isDark}
          latestResult={latestResult}
          activeImageUrl={activeImageUrl}
        />
      </main>

      <Footer
        isDark={isDark}
        onToggleTheme={handleToggleTheme}
        onNavigate={handleNavigate}
      />

      {/* Discreet Floating Theme & Scroll-to-Top Controls */}
      {showFloatingTools && (
        <div className="fixed bottom-5 right-5 z-30 flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white/95 dark:bg-[#0B111D]/95 text-slate-700 dark:text-slate-200 shadow-md hover:border-[#76B900] transition-colors cursor-pointer"
          >
            {isDark ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4 text-slate-700" />
            )}
          </button>
          <button
            type="button"
            onClick={() => handleNavigate('hero')}
            aria-label="Scroll back to top"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white/95 dark:bg-[#0B111D]/95 text-slate-700 dark:text-slate-200 shadow-md hover:border-[#76B900] transition-colors cursor-pointer"
          >
            <ArrowUp className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
