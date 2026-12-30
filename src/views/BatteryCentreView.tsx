import React, { useState } from 'react';
import { AppWindow, Star } from 'lucide-react';
import type { AppSettings, DeviceRecord } from '../engine/types';
import {
  CategoryIcon,
  ComponentBatteryRow,
  SectionHeader,
  formatRelativeTime,
} from '../components/shared';

interface BatteryCentreViewProps {
  devices: DeviceRecord[];
  settings: AppSettings;
  onSelectDevice: (id: string) => void;
  onToggleFavourite: (id: string) => void;
  onOpenQuickPopup: () => void;
}

export function BatteryCentreView({
  devices,
  settings,
  onSelectDevice,
  onToggleFavourite,
  onOpenQuickPopup,
}: BatteryCentreViewProps) {
  const [viewFilter, setViewFilter] = useState<'all' | 'multi' | 'favourites' | 'issues'>('all');

  const filtered = devices.filter((d) => {
    if (viewFilter === 'multi') return d.components.length > 1;
    if (viewFilter === 'favourites') return d.isFavourite;
    if (viewFilter === 'issues') {
      return d.components.some(
        (c) =>
          c.batteryStatus === 'Unsupported' ||
          c.batteryStatus === 'Unavailable' ||
          c.isStale ||
          (c.batteryPercentage !== null &&
            c.chargingStatus !== 'Charging' &&
            c.batteryPercentage < c.lowBatteryThreshold)
      );
    }
    return true;
  });

  const totalComponents = devices.reduce((acc, d) => acc + d.components.length, 0);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Battery Centre"
        subtitle={`Dynamic parent-child battery tracking across ${devices.length} devices and ${totalComponents} independent components. Missing readings are never displayed as 0%.`}
        actions={
          <button
            type="button"
            onClick={onOpenQuickPopup}
            className="inline-flex items-center gap-2 rounded-lg accent-bg px-3.5 py-2 text-xs font-medium text-white accent-ring whitespace-nowrap shrink-0"
          >
            <AppWindow className="h-3.5 w-3.5" aria-hidden="true" />
            Quick battery popup
          </button>
        }
      />

      {/* Segmented filter tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-900">
        {(
          [
            ['all', 'All devices'],
            ['multi', 'Multi-component'],
            ['favourites', 'Tray favourites'],
            ['issues', 'Low, stale & unsupported'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setViewFilter(key)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              viewFilter === key
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {filtered.map((device) => (
          <article
            key={device.id}
            className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-3">
              <button
                type="button"
                onClick={() => onSelectDevice(device.id)}
                className="flex min-w-0 items-center gap-3 text-left accent-ring rounded-lg"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <CategoryIcon category={device.category} className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {device.customLabel || device.name}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {device.connectionType} · {device.connectionState} · {device.components.length}{' '}
                    {device.components.length === 1 ? 'component' : 'components'}
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => onToggleFavourite(device.id)}
                aria-label={`${device.isFavourite ? 'Unpin' : 'Pin'} ${device.name} for tray monitoring`}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Star className={`h-4 w-4 ${device.isFavourite ? 'fill-amber-400 text-amber-400' : ''}`} />
              </button>
            </div>

            <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100 pt-2 dark:divide-slate-800/70 dark:border-slate-800">
              {device.components.map((comp) => (
                <ComponentBatteryRow
                  key={comp.componentId}
                  component={comp}
                  parentConnected={device.connectionState === 'Connected'}
                  criticalThreshold={settings.startup.criticalBatteryThreshold}
                  staleAfterMinutes={settings.startup.staleAfterMinutes}
                  showSource
                />
              ))}
            </div>

            {device.notes && (
              <p className="mt-3 border-t border-slate-100 pt-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                {device.notes} · Last seen {formatRelativeTime(device.lastDetectedAt)}
              </p>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
