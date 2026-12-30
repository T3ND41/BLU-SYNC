import React from 'react';
import {
  AlertTriangle,
  BatteryCharging,
  Bluetooth,
  BluetoothOff,
  ChevronRight,
  Compass,
  Package,
  RefreshCw,
  Star,
} from 'lucide-react';
import type {
  AppSettings,
  ConnectionEvent,
  DeviceCapabilities,
  DeviceRecord,
  DiscoveredCandidate,
  NavSection,
} from '../engine/types';
import type { PlaybackState } from '../engine/mediaEngine';
import { computeDashboardSummary } from '../engine/batteryEngine';
import {
  BatteryToneText,
  CategoryIcon,
  ComponentBatteryRow,
  SectionHeader,
  formatRelativeTime,
} from '../components/shared';
import { PodsControlDeck } from '../components/PodsShowcase';

interface DashboardViewProps {
  devices: DeviceRecord[];
  discovered: DiscoveredCandidate[];
  events: ConnectionEvent[];
  bluetoothEnabled: boolean;
  monitoringPaused: boolean;
  settings: AppSettings;
  activePodId: string;
  playback: PlaybackState;
  hostBattery?: { percentage: number; charging: boolean } | null;
  isNativeHost?: boolean;
  hasRealAudio?: boolean;
  onLoadAudioFiles?: (files: FileList) => void;
  onNativeVolumeStep?: (delta: 'up' | 'down') => void;
  onSelectPodDevice: (id: string) => void;
  onTogglePlay: () => void;
  onSkipPrev: () => void;
  onSkipNext: () => void;
  onSeekBackward: () => void;
  onSeekForward: () => void;
  onSeekTo: (positionSec: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onChangeVolume: (vol: number) => void;
  onToggleMute: () => void;
  onUpdateDeviceCapability: (deviceId: string, patch: Partial<DeviceCapabilities>) => void;
  onToggleBluetooth: () => void;
  onRefreshReadings: () => void;
  onNavigate: (section: NavSection) => void;
  onSelectDevice: (deviceId: string) => void;
}

export function DashboardView({
  devices,
  discovered,
  events,
  bluetoothEnabled,
  monitoringPaused,
  settings,
  activePodId,
  playback,
  hostBattery,
  isNativeHost,
  hasRealAudio,
  onLoadAudioFiles,
  onNativeVolumeStep,
  onSelectPodDevice,
  onTogglePlay,
  onSkipPrev,
  onSkipNext,
  onSeekBackward,
  onSeekForward,
  onSeekTo,
  onToggleShuffle,
  onCycleRepeat,
  onChangeVolume,
  onToggleMute,
  onUpdateDeviceCapability,
  onToggleBluetooth,
  onRefreshReadings,
  onNavigate,
  onSelectDevice,
}: DashboardViewProps) {
  const summary = computeDashboardSummary(devices, {
    criticalThreshold: settings.startup.criticalBatteryThreshold,
    staleAfterMinutes: settings.startup.staleAfterMinutes,
  });

  const earbudDevices = devices.filter(
    (d) =>
      d.category === 'Earbuds' &&
      d.components.some(
        (c) => c.componentType === 'Left Earbud' || c.componentType === 'Right Earbud'
      )
  );

  const activeDevices = devices
    .filter((d) => d.connectionState === 'Connected')
    .slice(0, 6);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Dashboard"
        subtitle={
          isNativeHost
            ? 'Live Windows hardware view powered by WMI port scanning, Bluetooth LE GATT, and local SQLite storage.'
            : 'Real-hardware view showing only actual readings exposed by this browser — no simulated device numbers.'
        }
        actions={
          <>
            <button
              type="button"
              onClick={onRefreshReadings}
              className="glass-panel inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors glass-panel-hover accent-ring dark:text-slate-100 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh readings
            </button>
            <button
              type="button"
              onClick={() => onNavigate('discover')}
              className="inline-flex items-center gap-2 rounded-xl accent-bg px-3.5 py-2 text-xs font-medium text-white shadow-sm transition-colors accent-ring whitespace-nowrap shrink-0"
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              Discover devices
            </button>
          </>
        }
      />

      {/* Hero Pods Left & Right + Full Media Controls (always accessible) */}
      <PodsControlDeck
        earbudDevices={earbudDevices}
        activePodId={activePodId}
        onSelectPodDevice={onSelectPodDevice}
        playback={playback}
        onTogglePlay={onTogglePlay}
        onSkipPrev={onSkipPrev}
        onSkipNext={onSkipNext}
        onSeekBackward={onSeekBackward}
        onSeekForward={onSeekForward}
        onSeekTo={onSeekTo}
        onToggleShuffle={onToggleShuffle}
        onCycleRepeat={onCycleRepeat}
        onChangeVolume={onChangeVolume}
        onToggleMute={onToggleMute}
        onUpdateCapability={onUpdateDeviceCapability}
        criticalThreshold={settings.startup.criticalBatteryThreshold}
        staleAfterMinutes={settings.startup.staleAfterMinutes}
        isNativeHost={isNativeHost}
        hasRealAudio={hasRealAudio}
        onLoadAudioFiles={onLoadAudioFiles}
        onNativeVolumeStep={onNativeVolumeStep}
        onConnectBluetooth={() => onNavigate('discover')}
      />

      {/* Primary KPI strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="glass-panel rounded-2xl p-4">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Total known devices
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {summary.totalKnown}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Tracked individually
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-4">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Connected now
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
            {summary.connected}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {summary.disconnected} disconnected
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-4">
          <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Low battery alerts
          </div>
          <div
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              summary.lowBatteryDevices > 0
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {summary.lowBatteryDevices}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {summary.lowBatteryComponents} components below threshold
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {hostBattery ? 'Laptop battery (live)' : 'Bluetooth radio'}
            </span>
            {!hostBattery && (
              <button
                type="button"
                onClick={onToggleBluetooth}
                aria-label={bluetoothEnabled ? 'Disable Bluetooth radio' : 'Enable Bluetooth radio'}
                className="text-xs font-medium accent-text hover:underline whitespace-nowrap shrink-0"
              >
                {bluetoothEnabled ? 'Turn off' : 'Turn on'}
              </button>
            )}
          </div>
          {hostBattery ? (
            <>
              <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {hostBattery.percentage}%
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {hostBattery.charging ? 'Plugged in / Charging' : 'On battery power'}
              </div>
            </>
          ) : (
            <>
              <div className="mt-2 flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
                {bluetoothEnabled ? (
                  <Bluetooth className="h-5 w-5 accent-text" aria-hidden="true" />
                ) : (
                  <BluetoothOff className="h-5 w-5 text-slate-400" aria-hidden="true" />
                )}
                <span>{bluetoothEnabled ? 'On' : 'Off'}</span>
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {monitoringPaused ? 'Monitoring paused' : `${summary.chargingComponents.length} charging`}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Main 2-column split */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="space-y-4 xl:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Active devices &amp; component batteries
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('battery')}
              className="inline-flex items-center gap-1 text-xs font-medium accent-text hover:underline whitespace-nowrap shrink-0"
            >
              Open Battery Centre
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {activeDevices.length === 0 ? (
            <div className="glass-panel rounded-2xl p-6 space-y-4">
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  No real devices connected yet
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  BlueSync no longer displays fabricated sample readings by default. Web browsers block automatic background scanning of Bluetooth and USB ports — click below to authorize a real device directly, or install the compiled Windows desktop app for automatic WMI &amp; Bluetooth detection.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('discover')}
                  className="rounded-xl accent-bg px-3.5 py-2 text-xs font-medium text-white whitespace-nowrap shrink-0"
                >
                  Connect real Bluetooth device
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('ports')}
                  className="glass-inset rounded-xl px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0"
                >
                  Probe USB / HID / Serial ports
                </button>
                <a
                  href="/downloads/BlueSync-Setup.exe"
                  download="BlueSync-Setup.exe"
                  className="glass-inset inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium accent-text whitespace-nowrap shrink-0"
                >
                  <Package className="h-3.5 w-3.5" aria-hidden="true" />
                  Download BlueSync-Setup.exe (52.4 MB)
                </a>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {activeDevices.map((device) => (
                <button
                  key={device.id}
                  type="button"
                  onClick={() => onSelectDevice(device.id)}
                  className="glass-panel glass-panel-hover flex flex-col rounded-2xl p-4 text-left transition-colors accent-ring"
                >
                  <div className="flex w-full items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="glass-inset flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-800 dark:text-slate-100">
                        <CategoryIcon category={device.category} className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {device.customLabel || device.name}
                          </span>
                          {device.isFavourite && (
                            <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400" aria-label="Favourite" />
                          )}
                        </div>
                        <div className="truncate text-xs text-slate-600 dark:text-slate-400">
                          {device.manufacturer} · {device.connectionType}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                  </div>

                  <div className="mt-3 w-full divide-y divide-slate-900/10 dark:divide-white/10">
                    {device.components.map((comp) => (
                      <ComponentBatteryRow
                        key={comp.componentId}
                        component={comp}
                        parentConnected={device.connectionState === 'Connected'}
                        criticalThreshold={settings.startup.criticalBatteryThreshold}
                        staleAfterMinutes={settings.startup.staleAfterMinutes}
                      />
                    ))}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Right rail */}
        <aside className="space-y-5">
          <div className="glass-panel rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Device alerts
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('notifications')}
                className="text-xs font-medium accent-text hover:underline"
              >
                View all
              </button>
            </div>

            {summary.alerts.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                No low-battery or stale reading warnings right now.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-900/10 dark:divide-white/10">
                {summary.alerts.slice(0, 4).map((alert) => (
                  <button
                    key={`${alert.componentId}-${alert.severity}`}
                    type="button"
                    onClick={() => onSelectDevice(alert.deviceId)}
                    className="flex w-full items-start gap-2.5 py-2.5 text-left hover:opacity-80"
                  >
                    <AlertTriangle
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        alert.severity === 'Critical Battery'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                        {alert.severity} · {alert.componentName}
                      </div>
                      <div className="truncate text-xs text-slate-600 dark:text-slate-400">
                        {alert.deviceName} · {alert.percentage !== null ? `${alert.percentage}%` : 'Stale'}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="glass-panel rounded-2xl p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <BatteryCharging className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              Charging now
            </h2>
            {summary.chargingComponents.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                No components currently reporting charging state.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-900/10 dark:divide-white/10">
                {summary.chargingComponents.map(({ device, component }) => (
                  <div
                    key={component.componentId}
                    className="flex items-center justify-between gap-2 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {device.customLabel || device.name}
                      </div>
                      <div className="text-slate-600 dark:text-slate-400">
                        {component.componentName}
                      </div>
                    </div>
                    <BatteryToneText
                      percentage={component.batteryPercentage}
                      status="Charging"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="glass-panel rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Nearby &amp; recent activity
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="text-xs font-medium accent-text hover:underline"
              >
                Timeline
              </button>
            </div>
            <div className="mt-3 divide-y divide-slate-900/10 dark:divide-white/10">
              {events.slice(0, 3).map((ev) => (
                <div key={ev.id} className="py-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                      {ev.eventType} · {ev.deviceName}
                    </span>
                    <span className="shrink-0 tabular-nums text-slate-500 dark:text-slate-400">
                      {formatRelativeTime(ev.timestamp)}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-slate-600 dark:text-slate-400">{ev.detail}</p>
                </div>
              ))}
            </div>
            <div className="mt-3 border-t border-slate-900/10 pt-3 dark:border-white/10">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                <span>{discovered.length} unpaired devices detected</span>
                <button
                  type="button"
                  onClick={() => onNavigate('release')}
                  className="inline-flex items-center gap-1 font-medium accent-text hover:underline"
                >
                  <Package className="h-3.5 w-3.5" aria-hidden="true" />
                  Windows Kit
                </button>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
