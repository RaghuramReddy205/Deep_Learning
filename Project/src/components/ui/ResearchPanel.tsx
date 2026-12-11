import React from 'react';

interface ResearchPanelProps {
  title?: string;
  subtitle?: string;
  kicker?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  accent?: 'green' | 'cyan' | 'neutral';
  noGlass?: boolean;
}

export const ResearchPanel: React.FC<ResearchPanelProps> = ({
  title,
  subtitle,
  kicker,
  headerRight,
  children,
  className = '',
  contentClassName = 'p-5 sm:p-6',
  accent = 'neutral',
  noGlass = false,
}) => {
  const topHighlight =
    accent === 'green'
      ? 'via-[#76B900]/70'
      : accent === 'cyan'
      ? 'via-cyan-500/70'
      : 'via-slate-400/25 dark:via-slate-500/25';

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-slate-200/90 dark:border-slate-800/90 ${
        noGlass
          ? 'bg-white dark:bg-[#0B111D]'
          : 'bg-white/88 dark:bg-[#0B111D]/82 backdrop-blur-md'
      } shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.35)] transition-colors duration-200 ${className}`}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent ${topHighlight} to-transparent`}
      />
      {(title || kicker || headerRight) && (
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800/80 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            {kicker && (
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                {kicker}
              </p>
            )}
            {title && (
              <h3 className="font-display text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                {title}
              </h3>
            )}
            {subtitle && (
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>
          {headerRight && <div className="shrink-0">{headerRight}</div>}
        </div>
      )}
      <div className={contentClassName}>{children}</div>
    </div>
  );
};

interface MetricTileProps {
  label: string;
  value: string | number;
  unit?: string;
  delta?: string;
  tone?: 'green' | 'cyan' | 'amber' | 'neutral';
  className?: string;
}

export const MetricTile: React.FC<MetricTileProps> = ({
  label,
  value,
  unit,
  delta,
  tone = 'neutral',
  className = '',
}) => {
  const toneClass =
    tone === 'green'
      ? 'text-[#4D8B00] dark:text-[#8EE000]'
      : tone === 'cyan'
      ? 'text-cyan-700 dark:text-cyan-400'
      : tone === 'amber'
      ? 'text-amber-700 dark:text-amber-400'
      : 'text-slate-900 dark:text-slate-100';

  return (
    <div
      className={`rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-slate-50/70 dark:bg-[#080D17]/80 p-4 ${className}`}
    >
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
        {label}
      </p>
      <div className="mt-1.5 flex items-baseline gap-1.5">
        <span className={`font-mono-tabular text-2xl font-semibold tracking-tight ${toneClass}`}>
          {value}
        </span>
        {unit && (
          <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
            {unit}
          </span>
        )}
      </div>
      {delta && (
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
          {delta}
        </p>
      )}
    </div>
  );
};

interface SectionHeaderProps {
  index: string;
  category: string;
  title: string;
  description: string;
  align?: 'left' | 'center';
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  index,
  category,
  title,
  description,
  align = 'left',
}) => {
  return (
    <div
      className={`mb-10 ${
        align === 'center' ? 'mx-auto max-w-3xl text-center' : 'max-w-3xl'
      }`}
    >
      <div
        className={`flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 mb-3 ${
          align === 'center' ? 'justify-center' : ''
        }`}
      >
        <span className="font-mono-tabular text-[#4D8B00] dark:text-[#8EE000] font-semibold">
          {index}
        </span>
        <span aria-hidden="true">/</span>
        <span>{category}</span>
      </div>
      <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
        {title}
      </h2>
      <p className="mt-3 text-base text-slate-600 dark:text-slate-300 leading-relaxed">
        {description}
      </p>
    </div>
  );
};

interface SegmentedTabOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedTabsProps<T extends string> {
  options: SegmentedTabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
}

export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: SegmentedTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/90 dark:bg-[#070B13] p-1"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#76B900] ${
              active
                ? 'bg-white dark:bg-[#141E30] text-slate-950 dark:text-white shadow-xs border border-slate-200/80 dark:border-slate-700/80'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 border border-transparent'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
