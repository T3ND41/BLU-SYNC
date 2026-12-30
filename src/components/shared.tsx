import React from 'react';
import {
  BatteryCharging,
  Bluetooth,
  Gamepad2,
  Headphones,
  Keyboard,
  Mouse,
  Radio,
  Speaker,
  Watch,
  Cpu,
  AlertTriangle,
} from 'lucide-react';
import type {
  BatteryStatus,
  DeviceCategory,
  DeviceComponent,
  SupportStatus,
} from '../engine/types';
import { formatBatteryValue, resolveComponentStatus } from '../engine/batteryEngine';

export function CategoryIcon({
  category,
  className = 'w-4 h-4',
}: {
  category: DeviceCategory;
  className?: string;
}) {
  switch (category) {
    case 'Earbuds':
    case 'Headphones':
      return <Headphones className={className} />;
    case 'Speaker':
      return <Speaker className={className} />;
    case 'Keyboard':
      return <Keyboard className={className} />;
    case 'Mouse':
      return <Mouse className={className} />;
    case 'Controller':
      return <Gamepad2 className={className} />;
    case 'Smartwatch':
    case 'Tracker':
      return <Watch className={className} />;
    case 'Sensor':
      return <Cpu className={className} />;
    default:
      return <Bluetooth className={className} />;
  }
}

export function formatRelativeTime(iso: string | null): string {
  if (!iso) return 'Never';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return 'Unknown';
  const diffMin = Math.round((Date.now() - ts) / 60_000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.round(diffHr / 24);
  return `${diffDay}d ago`;
}

export function BatteryToneText({
  percentage,
  status,
  threshold = 20,
  critical = 15,
}: {
  percentage: number | null;
  status: BatteryStatus;
  threshold?: number;
  critical?: number;
}) {
  if (percentage === null) {
    return (
      <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
        {formatBatteryValue(percentage, status)}
      </span>
    );
  }
  const color =
    status === 'Charging' || status === 'Fully Charged'
      ? 'text-emerald-700 dark:text-emerald-400'
      : percentage <= critical
        ? 'text-red-700 dark:text-red-400'
        : percentage < threshold
          ? 'text-amber-700 dark:text-amber-400'
          : status === 'Stale'
            ? 'text-amber-700 dark:text-amber-400'
            : 'text-slate-900 dark:text-slate-100';

  return (
    <span className={`font-mono text-sm font-semibold tabular-nums ${color}`}>
      {formatBatteryValue(percentage, status)}
    </span>
  );
}

export function BatteryProgressBar({
  percentage,
  status,
  threshold = 20,
  critical = 15,
}: {
  percentage: number | null;
  status: BatteryStatus;
  threshold?: number;
  critical?: number;
}) {
  if (percentage === null) {
    return (
      <div
        className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800"
        aria-label="Battery level unavailable"
      />
    );
  }

  const fill =
    status === 'Charging' || status === 'Fully Charged'
      ? 'bg-emerald-600 dark:bg-emerald-500'
      : percentage <= critical
        ? 'bg-red-600 dark:bg-red-500'
        : percentage < threshold
          ? 'bg-amber-500 dark:bg-amber-400'
          : status === 'Stale'
            ? 'bg-amber-500/80 dark:bg-amber-400/80'
            : 'accent-bg';

  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
      <div
        className={`h-full rounded-full transition-all duration-200 ${fill}`}
        style={{ width: `${Math.max(0, Math.min(100, percentage))}%` }}
      />
    </div>
  );
}

export function ComponentBatteryRow({
  component,
  parentConnected,
  criticalThreshold,
  staleAfterMinutes,
  showSource = false,
}: {
  component: DeviceComponent;
  parentConnected: boolean;
  criticalThreshold: number;
  staleAfterMinutes: number;
  showSource?: boolean;
}) {
  const resolved = resolveComponentStatus(component, parentConnected, {
    criticalThreshold,
    staleAfterMinutes,
  });

  const isWarning =
    resolved.percentage !== null &&
    parentConnected &&
    resolved.status !== 'Charging' &&
    resolved.status !== 'Fully Charged' &&
    resolved.percentage < component.lowBatteryThreshold;

  return (
    <div className="space-y-1.5 py-2">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-sm font-medium text-slate-900 dark:text-slate-100">
            <span className="truncate">{component.componentName}</span>
            {resolved.status === 'Charging' && (
              <BatteryCharging className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-label="Charging" />
            )}
            {isWarning && (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-label="Low battery" />
            )}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            <span>{resolved.label}</span>
            <span aria-hidden="true"> · </span>
            <span className="tabular-nums">{formatRelativeTime(component.lastUpdated)}</span>
            {showSource && (
              <>
                <span aria-hidden="true"> · </span>
                <span>{component.batterySource}</span>
              </>
            )}
          </div>
        </div>
        <BatteryToneText
          percentage={resolved.percentage}
          status={resolved.status}
          threshold={component.lowBatteryThreshold}
          critical={criticalThreshold}
        />
      </div>
      <BatteryProgressBar
        percentage={resolved.percentage}
        status={resolved.status}
        threshold={component.lowBatteryThreshold}
        critical={criticalThreshold}
      />
    </div>
  );
}

export function supportToneClass(status: SupportStatus): string {
  switch (status) {
    case 'Fully Supported':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'Partially Supported':
      return 'text-blue-700 dark:text-blue-400';
    case 'Experimental':
      return 'text-amber-700 dark:text-amber-400';
    case 'Unsupported':
      return 'text-red-700 dark:text-red-400';
    default:
      return 'text-slate-600 dark:text-slate-400';
  }
}

export function SectionHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 dark:border-slate-800 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          {title}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function ConnectionMethodLabel({
  type,
  state,
}: {
  type: string;
  state: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
      <Radio className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{type}</span>
      <span aria-hidden="true">·</span>
      <span
        className={
          state === 'Connected'
            ? 'text-emerald-700 dark:text-emerald-400 font-medium'
            : state === 'Unavailable'
              ? 'text-red-700 dark:text-red-400 font-medium'
              : 'text-slate-500 dark:text-slate-400'
        }
      >
        {state}
      </span>
    </span>
  );
}

export function ToggleSwitch({
  checked,
  onChange,
  label,
  description,
  id,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  id: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <div className="text-sm font-medium text-slate-900 dark:text-slate-100">{label}</div>
        {description && (
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</p>
        )}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors accent-ring ${
          checked
            ? 'accent-bg border-transparent'
            : 'border-slate-300 bg-slate-200 dark:border-slate-700 dark:bg-slate-800'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </button>
    </div>
  );
}
