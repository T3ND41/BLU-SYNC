import React, { useState } from 'react';
import {
  Bell,
  CheckCheck,
  Download,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { AccentColor, AppSettings, NotificationItem, ThemeMode } from '../engine/types';
import { SectionHeader, ToggleSwitch, formatRelativeTime } from '../components/shared';

export function NotificationsView({
  notifications,
  onMarkAllRead,
  onMarkRead,
  onClearAll,
  onSelectDevice,
}: {
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onMarkRead: (id: string) => void;
  onClearAll: () => void;
  onSelectDevice: (id: string) => void;
}) {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [permStatus, setPermStatus] = useState<string | null>(null);

  const visible = notifications.filter((n) => (filter === 'unread' ? !n.read : true));

  const requestBrowserNotifications = async () => {
    if (typeof Notification === 'undefined') {
      setPermStatus('Browser Notification API is not supported in this context.');
      return;
    }
    const res = await Notification.requestPermission();
    setPermStatus(`Browser notification permission: ${res}. On Windows, BlueSync uses native toast notifications.`);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Notifications"
        subtitle="Unified alert log for low battery, critical battery, stale readings, connections, and unsupported hardware."
        actions={
          <>
            <button
              type="button"
              onClick={requestBrowserNotifications}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap shrink-0"
            >
              <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              Test desktop permission
            </button>
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap shrink-0"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Mark all read
            </button>
            <button
              type="button"
              onClick={onClearAll}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-900 dark:text-red-400 whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear
            </button>
          </>
        }
      />

      {permStatus && (
        <p className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
          {permStatus}
        </p>
      )}

      <div className="inline-flex gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-900">
        {(['all', 'unread'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              filter === tab
                ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400'
            }`}
          >
            {tab === 'all' ? `All (${notifications.length})` : `Unread (${notifications.filter((n) => !n.read).length})`}
          </button>
        ))}
      </div>

      <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        {visible.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No notifications to display.
          </div>
        ) : (
          visible.map((item) => (
            <div
              key={item.id}
              className={`flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between ${
                item.read ? 'opacity-70' : ''
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  <span>{item.title}</span>
                  <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                    · {formatRelativeTime(item.timestamp)}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{item.message}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {item.deviceId && (
                  <button
                    type="button"
                    onClick={() => onSelectDevice(item.deviceId!)}
                    className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    Open device
                  </button>
                )}
                {!item.read && (
                  <button
                    type="button"
                    onClick={() => onMarkRead(item.id)}
                    className="rounded-lg accent-soft px-3 py-1.5 text-xs font-medium accent-text"
                  >
                    Mark read
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function SettingsView({
  settings,
  onUpdateSettings,
  onExportSettings,
  onResetAllData,
  onTestMinimizeToTray,
}: {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onExportSettings: () => void;
  onResetAllData: () => void;
  onTestMinimizeToTray: () => void;
}) {
  const updateStartup = (patch: Partial<AppSettings['startup']>) => {
    onUpdateSettings({
      startup: { ...settings.startup, ...patch },
    });
  };

  const accents: { id: AccentColor; label: string; swatch: string }[] = [
    { id: 'cobalt', label: 'Cobalt Blue', swatch: 'bg-blue-600' },
    { id: 'teal', label: 'Slate Teal', swatch: 'bg-teal-600' },
    { id: 'indigo', label: 'Graphite Indigo', swatch: 'bg-indigo-600' },
    { id: 'amber', label: 'Amber Copper', swatch: 'bg-amber-600' },
  ];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Settings"
        subtitle="Configure appearance, Windows startup and system tray behaviour, background efficiency, and local privacy."
        actions={
          <button
            type="button"
            onClick={onExportSettings}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export settings JSON
          </button>
        }
      />

      {/* Appearance */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Appearance &amp; accent
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-2">
          <div>
            <div className="text-xs font-medium text-slate-600 dark:text-slate-400">Theme mode</div>
            <div className="mt-2 inline-flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(['light', 'dark', 'system'] as ThemeMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: mode })}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-medium capitalize transition-colors ${
                    settings.theme === mode
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="text-xs font-medium text-slate-600 dark:text-slate-400">Accent colour</div>
            <div className="mt-2 flex flex-wrap gap-2">
              {accents.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => onUpdateSettings({ accent: acc.id })}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    settings.accent === acc.id
                      ? 'accent-border accent-soft accent-text'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span className={`h-3 w-3 rounded-full ${acc.swatch}`} aria-hidden="true" />
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Windows Startup & Background Operation */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Windows startup &amp; background operation
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Startup is opt-in and never enabled secretly. Changes persist locally and mirror HKCU\...\Run on Windows.
            </p>
          </div>
          <button
            type="button"
            onClick={onTestMinimizeToTray}
            className="rounded-lg accent-bg px-3.5 py-2 text-xs font-medium text-white accent-ring whitespace-nowrap shrink-0"
          >
            Preview minimize to tray
          </button>
        </div>

        <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
          <ToggleSwitch
            id="st-windows"
            checked={settings.startup.startWithWindows}
            onChange={(v) => updateStartup({ startWithWindows: v })}
            label="Start BlueSync when Windows starts"
            description="Registers the user-scoped Windows Run key only when toggled on."
          />
          <ToggleSwitch
            id="st-minimized"
            checked={settings.startup.startMinimized}
            onChange={(v) => updateStartup({ startMinimized: v })}
            label="Start minimized"
            description="Launches quietly into the notification area using --minimized."
          />
          <ToggleSwitch
            id="st-bg-monitor"
            checked={settings.startup.enableBackgroundMonitoring}
            onChange={(v) => updateStartup({ enableBackgroundMonitoring: v })}
            label="Enable background monitoring"
            description="Continues event-driven device and battery tracking while hidden."
          />
          <ToggleSwitch
            id="st-min-tray"
            checked={settings.startup.minimizeToTray}
            onChange={(v) => updateStartup({ minimizeToTray: v })}
            label="Minimize to system tray"
            description="Moves BlueSync out of the taskbar when minimized."
          />
          <ToggleSwitch
            id="st-close-tray"
            checked={settings.startup.closeToTray}
            onChange={(v) => updateStartup({ closeToTray: v })}
            label="Close to system tray"
            description="Keeps background monitoring running when the main window is closed."
          />
          <ToggleSwitch
            id="st-bg-notif"
            checked={settings.startup.enableBackgroundNotifications}
            onChange={(v) => updateStartup({ enableBackgroundNotifications: v })}
            label="Enable background notifications"
            description="Delivers low-battery and disconnect alerts while the window is closed."
          />
          <ToggleSwitch
            id="st-battery-saver"
            checked={settings.startup.pauseMonitoringOnBatterySaver}
            onChange={(v) => updateStartup({ pauseMonitoringOnBatterySaver: v })}
            label="Throttle polling on Windows Battery Saver"
            description="Reduces optional wakeups to keep background CPU and power overhead low."
          />
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3 dark:border-slate-800">
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
            Critical battery threshold (%)
            <input
              type="number"
              min={5}
              max={30}
              value={settings.startup.criticalBatteryThreshold}
              onChange={(e) =>
                updateStartup({ criticalBatteryThreshold: Math.max(5, Math.min(30, Number(e.target.value))) })
              }
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </label>
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
            Stale reading timeout (min)
            <input
              type="number"
              min={10}
              max={240}
              value={settings.startup.staleAfterMinutes}
              onChange={(e) =>
                updateStartup({ staleAfterMinutes: Math.max(10, Math.min(240, Number(e.target.value))) })
              }
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </label>
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
            Quiet hours (local)
            <div className="mt-1 flex items-center gap-2">
              <input
                type="time"
                value={settings.startup.quietHoursStart}
                onChange={(e) => updateStartup({ quietHoursStart: e.target.value })}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <span className="text-slate-400">to</span>
              <input
                type="time"
                value={settings.startup.quietHoursEnd}
                onChange={(e) => updateStartup({ quietHoursEnd: e.target.value })}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-2 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </label>
        </div>
      </section>

      {/* Privacy & Local Data */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Privacy &amp; local data
        </h2>
        <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
          <ToggleSwitch
            id="st-local-only"
            checked={settings.privacyLocalOnly}
            onChange={(v) => onUpdateSettings({ privacyLocalOnly: v })}
            label="Local-only storage mode"
            description="No telemetry, no cloud sync, no background uploads."
          />
          <ToggleSwitch
            id="st-sim-notice"
            checked={settings.showSimulatedNotice}
            onChange={(v) => onUpdateSettings({ showSimulatedNotice: v })}
            label="Show simulated hardware disclosure bar"
            description="Clearly distinguishes simulated browser preview data from live Windows hardware."
          />
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Reset all local preview records back to initial seeded state.
          </span>
          <button
            type="button"
            onClick={onResetAllData}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3.5 py-2 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/30"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset local data
          </button>
        </div>
      </section>
    </div>
  );
}
