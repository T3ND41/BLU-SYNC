import React, { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Stethoscope } from 'lucide-react';
import type {
  AppSettings,
  BatteryReadingPoint,
  ConnectionEvent,
  DeviceRecord,
} from '../engine/types';
import { analyzeDiagnostics, summarizeBatteryTrend } from '../engine/batteryEngine';
import { exportBatteryHistoryCsv } from '../engine/automationEngine';
import { SectionHeader, formatRelativeTime } from '../components/shared';

interface HistoryViewProps {
  devices: DeviceRecord[];
  history: BatteryReadingPoint[];
  events: ConnectionEvent[];
  settings: AppSettings;
}

export function HistoryView({ devices, history, events, settings }: HistoryViewProps) {
  const [selectedComponent, setSelectedComponent] = useState<string>('cmp-aeropods-left');
  const [rangeHours, setRangeHours] = useState<number>(24);

  const componentOptions = useMemo(() => {
    const map = new Map<string, string>();
    history.forEach((h) => map.set(h.componentId, h.componentName));
    return Array.from(map.entries());
  }, [history]);

  const filteredSeries = useMemo(() => {
    const cutoff = Date.now() - rangeHours * 3_600_000;
    return history
      .filter(
        (h) =>
          h.componentId === selectedComponent && Date.parse(h.timestamp) >= cutoff
      )
      .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp))
      .map((h) => ({
        time: new Date(h.timestamp).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        }),
        percentage: h.percentage,
        charging: h.chargingStatus,
      }));
  }, [history, selectedComponent, rangeHours]);

  const trendSummary = useMemo(
    () =>
      summarizeBatteryTrend(
        history.filter((h) => h.componentId === selectedComponent)
      ),
    [history, selectedComponent]
  );

  const diagnostics = useMemo(
    () =>
      analyzeDiagnostics(devices, {
        staleAfterMinutes: settings.startup.staleAfterMinutes,
      }),
    [devices, settings.startup.staleAfterMinutes]
  );

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Device History & Diagnostics"
        subtitle="Local SQLite-modeled event timeline, per-component battery trends, and actionable diagnostics."
        actions={
          <>
            <button
              type="button"
              onClick={() =>
                downloadFile(
                  'bluesync-battery-history.csv',
                  exportBatteryHistoryCsv(history),
                  'text/csv'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={() =>
                downloadFile(
                  'bluesync-diagnostics.json',
                  JSON.stringify({ exportedAt: new Date().toISOString(), diagnostics }, null, 2),
                  'application/json'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg accent-bg px-3.5 py-2 text-xs font-medium text-white accent-ring whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export Diagnostics
            </button>
          </>
        }
      />

      {/* Battery Trend Chart */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Component battery trend
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{trendSummary}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select component series"
              value={selectedComponent}
              onChange={(e) => setSelectedComponent(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              {componentOptions.map(([id, name]) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </select>
            <select
              aria-label="Select time range"
              value={rangeHours}
              onChange={(e) => setRangeHours(Number(e.target.value))}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <option value={6}>Last 6 hours</option>
              <option value={24}>Last 24 hours</option>
              <option value={168}>Last 7 days</option>
            </select>
          </div>
        </div>

        <div className="mt-5 h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={filteredSeries} margin={{ top: 8, right: 16, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.25} />
              <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748b' }} unit="%" />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: '8px',
                  fontSize: '12px',
                  color: '#f8fafc',
                }}
              />
              <Line
                type="monotone"
                dataKey="percentage"
                stroke="#2563eb"
                strokeWidth={2.5}
                dot={{ r: 4, fill: '#2563eb' }}
                activeDot={{ r: 6 }}
                connectNulls={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Timeline */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Activity timeline
          </h2>
          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {events.map((ev) => (
              <div key={ev.id} className="py-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {ev.eventType} · {ev.deviceName}
                  </span>
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">
                    {formatRelativeTime(ev.timestamp)}
                  </span>
                </div>
                <p className="mt-0.5 text-slate-600 dark:text-slate-400">{ev.detail}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Diagnostics */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
            <Stethoscope className="h-4 w-4 accent-text" aria-hidden="true" />
            Automated diagnostics ({diagnostics.length})
          </h2>
          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {diagnostics.length === 0 ? (
              <p className="py-4 text-xs text-slate-500 dark:text-slate-400">
                No diagnostic anomalies detected.
              </p>
            ) : (
              diagnostics.map((issue) => (
                <div key={issue.id} className="space-y-1 py-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {issue.category} · {issue.deviceName}
                    </span>
                    <span
                      className={`font-medium ${
                        issue.severity === 'Error'
                          ? 'text-red-700 dark:text-red-400'
                          : issue.severity === 'Warning'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {issue.severity}
                    </span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">{issue.summary}</p>
                  <p className="text-slate-500 dark:text-slate-400">{issue.recommendation}</p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
