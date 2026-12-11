import React, { useState } from 'react';
import {
  Binary,
  Cloud,
  Code2,
  Cpu,
  Eye,
  Flame,
  Gauge,
  Network,
} from 'lucide-react';
import { TECHNOLOGIES } from '../data/projectData';
import { SectionHeader } from './ui/ResearchPanel';

const TECH_ICONS = [Code2, Flame, Cpu, Binary, Network, Gauge, Eye, Cloud];

interface TiltCardProps {
  name: string;
  category: string;
  version: string;
  description: string;
  metrics: string;
  accent: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const TechTiltCard: React.FC<TiltCardProps> = ({
  name,
  category,
  version,
  description,
  metrics,
  accent,
  Icon,
}) => {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, hovered: false });

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    const ry = (x - 0.5) * 14;
    const rx = -(y - 0.5) * 14;
    setTilt({ rx, ry, gx: x * 100, gy: y * 100, hovered: true });
  };

  const handlePointerLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, hovered: false });
  };

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{
        transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
        transition: tilt.hovered
          ? 'transform 80ms ease-out'
          : 'transform 320ms cubic-bezier(0.16, 1, 0.3, 1)',
      }}
      className="group relative overflow-hidden rounded-xl border border-slate-200/90 dark:border-slate-800/90 bg-white/90 dark:bg-[#0B111D]/88 p-5 shadow-xs hover:border-[#76B900]/70 will-change-transform"
    >
      {/* Dynamic cursor-tracked specular glow */}
      <div
        aria-hidden="true"
        style={{
          background: `radial-gradient(240px circle at ${tilt.gx}% ${tilt.gy}%, ${accent}24, transparent 70%)`,
          opacity: tilt.hovered ? 1 : 0,
        }}
        className="pointer-events-none absolute inset-0 transition-opacity duration-200"
      />

      <div className="relative z-10 flex items-start justify-between gap-3">
        <div
          style={{ borderColor: `${accent}45`, backgroundColor: `${accent}14`, color: accent }}
          className="flex h-11 w-11 items-center justify-center rounded-lg border"
        >
          <Icon className="h-5 w-5" />
        </div>
        <span className="font-mono-tabular text-xs font-medium text-slate-500 dark:text-slate-400">
          {version}
        </span>
      </div>

      <div className="relative z-10 mt-4">
        <h3 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
          {name}
        </h3>
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-0.5">
          {category}
        </p>
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {description}
        </p>
      </div>

      <div className="relative z-10 mt-4 pt-3 border-t border-slate-200/70 dark:border-slate-800/70">
        <p className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400 truncate">
          {metrics}
        </p>
      </div>
    </div>
  );
};

export const TechnologiesSection: React.FC = () => {
  return (
    <section id="technologies" className="py-20 sm:py-24 px-5 sm:px-8">
      <div className="mx-auto max-w-[1320px]">
        <SectionHeader
          index="06"
          category="Core Technology Stack"
          title="Hardware-to-Compiler Deep Learning Toolchain"
          description="Eight tightly integrated frameworks and GPU libraries bridging Python model definition to bare-metal NVIDIA Tensor Core execution."
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {TECHNOLOGIES.map((tech, idx) => (
            <TechTiltCard
              key={tech.name}
              name={tech.name}
              category={tech.category}
              version={tech.version}
              description={tech.description}
              metrics={tech.metrics}
              accent={tech.accent}
              Icon={TECH_ICONS[idx % TECH_ICONS.length]}
            />
          ))}
        </div>
      </div>
    </section>
  );
};
