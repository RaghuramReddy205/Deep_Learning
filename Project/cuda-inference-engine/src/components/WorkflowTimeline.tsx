import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { WORKFLOW_STEPS } from '../data/projectData';
import { ResearchPanel, SectionHeader } from './ui/ResearchPanel';

gsap.registerPlugin(ScrollTrigger);

export const WorkflowTimeline: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const spineFillRef = useRef<HTMLDivElement | null>(null);
  const [activeStepIdx, setActiveStepIdx] = useState(0);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !containerRef.current) return;

    const ctx = gsap.context(() => {
      if (spineFillRef.current) {
        gsap.fromTo(
          spineFillRef.current,
          { scaleY: 0 },
          {
            scaleY: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: containerRef.current,
              start: 'top 65%',
              end: 'bottom 70%',
              scrub: 0.4,
            },
          }
        );
      }

      const items = gsap.utils.toArray<HTMLElement>('.workflow-step-card');
      items.forEach((el, idx) => {
        gsap.fromTo(
          el,
          { opacity: 0.35, y: 20 },
          {
            opacity: 1,
            y: 0,
            duration: 0.45,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: el,
              start: 'top 82%',
              onEnter: () => setActiveStepIdx(idx),
              onEnterBack: () => setActiveStepIdx(idx),
            },
          }
        );
      });
    }, containerRef);

    return () => ctx.revert();
  }, []);

  return (
    <section id="workflow" className="py-20 sm:py-24 px-5 sm:px-8">
      <div className="mx-auto max-w-[1120px]">
        <SectionHeader
          index="07"
          category="Engineering Execution Flow"
          title="Nine-Stage End-to-End Project Workflow"
          description="Scroll through the complete lifecycle from raw input acquisition and GPU preprocessing through ONNX lowering, TensorRT compilation, and quantitative latency verification."
        />

        <div ref={containerRef} className="relative pl-8 sm:pl-12">
          {/* Background vertical spine */}
          <div
            aria-hidden="true"
            className="absolute left-3 sm:left-5 top-2 bottom-2 w-[2px] bg-slate-200 dark:bg-slate-800"
          />
          {/* Scroll-driven glowing emerald-cyan progress spine */}
          <div
            ref={spineFillRef}
            aria-hidden="true"
            className="absolute left-3 sm:left-5 top-2 bottom-2 w-[2px] origin-top bg-gradient-to-b from-[#76B900] via-[#8EE000] to-cyan-400"
          />

          <div className="space-y-5">
            {WORKFLOW_STEPS.map((item, idx) => {
              const isHighlighted = idx <= activeStepIdx;
              return (
                <div key={item.step} className="workflow-step-card relative">
                  {/* Spine Node Marker */}
                  <div
                    aria-hidden="true"
                    className={`absolute -left-8 sm:-left-12 top-5 flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-full border text-[10px] font-mono-tabular font-semibold transition-colors duration-200 ${
                      isHighlighted
                        ? 'border-[#76B900] bg-[#4D8B00] dark:bg-[#76B900] text-white dark:text-slate-950'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B111D] text-slate-500'
                    }`}
                  >
                    {item.step}
                  </div>

                  <ResearchPanel
                    contentClassName="p-4 sm:p-5"
                    accent={isHighlighted ? 'green' : 'neutral'}
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="font-display text-base sm:text-lg font-semibold text-slate-950 dark:text-white">
                        {item.step}. {item.title}
                      </h3>
                      <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {item.phase}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.summary}
                    </p>
                    <div className="mt-3 rounded-md border border-slate-200/80 dark:border-slate-800/80 bg-slate-50 dark:bg-[#070B14] px-3 py-2 font-mono-tabular text-xs text-slate-700 dark:text-cyan-300 overflow-x-auto">
                      {item.codeHint}
                    </div>
                  </ResearchPanel>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
