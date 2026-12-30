import React, { useState } from 'react';
import {
  BellRing,
  Check,
  ExternalLink,
  MapPinOff,
  Mic,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AudioEndpoint, DeviceCapabilities, DeviceRecord } from '../engine/types';
import { describeRssiProximity } from '../engine/batteryEngine';
import {
  CategoryIcon,
  SectionHeader,
  formatRelativeTime,
} from '../components/shared';

export function AudioCentreView({
  endpoints,
  devices,
  onSetDefault,
  onUpdateVolume,
  onToggleMute,
  onUpdateDeviceCapability,
}: {
  endpoints: AudioEndpoint[];
  devices: DeviceRecord[];
  onSetDefault: (endpointId: string) => void;
  onUpdateVolume: (endpointId: string, volume: number) => void;
  onToggleMute: (endpointId: string) => void;
  onUpdateDeviceCapability: (deviceId: string, patch: Partial<DeviceCapabilities>) => void;
}) {
  const playback = endpoints.filter((e) => e.direction === 'Playback');
  const recording = endpoints.filter((e) => e.direction === 'Recording');
  const audioDevices = devices.filter(
    (d) => d.category === 'Earbuds' || d.category === 'Headphones' || d.category === 'Speaker'
  );

  const renderEndpointList = (list: AudioEndpoint[], isMic: boolean) => (
    <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
      {list.map((ep) => (
        <div
          key={ep.id}
          className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {isMic ? <Mic className="h-4 w-4" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {ep.name}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {ep.connectionState} · {ep.sampleRate}
                {ep.isDefault ? ' · Default' : ''}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {ep.capabilities.join(' · ')}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onToggleMute(ep.id)}
              aria-label={ep.muted ? `Unmute ${ep.name}` : `Mute ${ep.name}`}
              className={`rounded-lg border p-2 transition-colors ${
                ep.muted
                  ? 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300'
              }`}
            >
              {ep.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={100}
                aria-label={`Volume for ${ep.name}`}
                value={ep.muted ? 0 : ep.volume}
                onChange={(e) => onUpdateVolume(ep.id, Number(e.target.value))}
                className="w-28 accent-blue-600"
              />
              <span className="w-9 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                {ep.muted ? 'Mute' : `${ep.volume}%`}
              </span>
            </div>
            <button
              type="button"
              disabled={ep.isDefault}
              onClick={() => onSetDefault(ep.id)}
              className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                ep.isDefault
                  ? 'accent-border accent-soft accent-text cursor-default'
                  : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200'
              }`}
            >
              {ep.isDefault && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
              {ep.isDefault ? 'Default' : 'Set default'}
            </button>
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Audio Centre"
        subtitle="Manage playback and recording endpoints alongside supported hardware-specific audio controls."
      />

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Playback devices
        </h2>
        {renderEndpointList(playback, false)}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Recording devices
        </h2>
        {renderEndpointList(recording, true)}
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Headphone &amp; earbud hardware controls
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Only controls advertised as supported by each device profile are interactive. Unsupported models display an explanation instead of fake toggles.
        </p>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {audioDevices.map((dev) => {
            const hasAnc = dev.capabilities.anc || dev.capabilities.transparency || dev.capabilities.ambientMode;
            const ancOptions = (['Off', 'ANC', 'Transparency', 'Ambient'] as const).filter(
              (m) =>
                m === 'Off' ||
                (m === 'ANC' && dev.capabilities.anc) ||
                (m === 'Transparency' && dev.capabilities.transparency) ||
                (m === 'Ambient' && dev.capabilities.ambientMode)
            );
            return (
              <div
                key={dev.id}
                className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {dev.customLabel || dev.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {dev.manufacturer} · Firmware {dev.capabilities.firmwareVersion || 'Unknown'}
                    </div>
                  </div>
                  {dev.capabilities.manufacturerAppUrl && (
                    <a
                      href={dev.capabilities.manufacturerAppUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium accent-text hover:underline whitespace-nowrap shrink-0"
                    >
                      Vendor app
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                </div>

                {!hasAnc && !dev.capabilities.equalizer ? (
                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                    {dev.capabilities.unsupportedReason ||
                      'No advanced audio controls are exposed for this device over Windows APIs.'}
                  </p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {hasAnc && (
                      <div className="space-y-1.5">
                        <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                          Noise control
                        </div>
                        <div className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                          {ancOptions.map((mode) => (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => onUpdateDeviceCapability(dev.id, { activeAncMode: mode })}
                              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                                (dev.capabilities.activeAncMode || 'Off') === mode
                                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100'
                                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                              }`}
                            >
                              {mode}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {dev.capabilities.equalizer && (
                      <div className="space-y-1.5">
                        <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                          Equalizer preset
                        </div>
                        <div className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                          {(['Flat', 'Vocal', 'Bass Boost', 'Studio'] as const).map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => onUpdateDeviceCapability(dev.id, { activeEqPreset: preset })}
                              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                                (dev.capabilities.activeEqPreset || 'Flat') === preset
                                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-950 dark:text-slate-100'
                                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                              }`}
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Spatial audio: {dev.capabilities.spatialAudio ? 'Supported' : 'Unsupported'} · Wear detection:{' '}
                      {dev.capabilities.wearDetection ? 'Supported' : 'Unsupported'} · Touch controls:{' '}
                      {dev.capabilities.touchControls ? 'Supported' : 'Unsupported'}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export function DeviceFinderView({
  devices,
  onTriggerAlert,
}: {
  devices: DeviceRecord[];
  onTriggerAlert: (device: DeviceRecord) => void;
}) {
  const [alertNotice, setAlertNotice] = useState<string | null>(null);

  const handlePlayTone = (device: DeviceRecord) => {
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = () => {
        ctx.close().catch(() => {});
      };
      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    } catch {
      // Ignore autoplay errors in restricted sandboxes
    }
    setAlertNotice(`Sent sound alert chime request for "${device.name}".`);
    onTriggerAlert(device);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Device Finder"
        subtitle="Inspect last detected timestamps, last known signal strength, and approximate proximity."
      />

      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <MapPinOff className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
        <div>
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            No GPS tracking:
          </span>{' '}
          Ordinary Bluetooth accessories do not expose geographic coordinates. RSSI signal strength (dBm) is only an approximate proximity indicator influenced by walls, desks, and interference.
        </div>
      </div>

      {alertNotice && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-medium text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200">
          {alertNotice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {devices.map((device) => {
          const prox = describeRssiProximity(device.rssiDbm);
          return (
            <div
              key={device.id}
              className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <CategoryIcon category={device.category} className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {device.customLabel || device.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Last seen {formatRelativeTime(device.lastDetectedAt)} · Connected {formatRelativeTime(device.lastConnectedAt)}
                    </div>
                  </div>
                </div>
                <span className="font-mono text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                  {device.rssiDbm !== null ? `${device.rssiDbm} dBm` : 'N/A'}
                </span>
              </div>

              <div className="mt-4 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">{prox.label}</span>
                  <span className="text-slate-500 dark:text-slate-400">{prox.approxDistance}</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full accent-bg transition-all duration-200"
                    style={{ width: `${prox.percentStrength}%` }}
                  />
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">
                  {device.capabilities.soundAlert
                    ? 'Sound alert supported (simulated chime)'
                    : 'Sound alert unavailable on this hardware'}
                </span>
                {device.capabilities.soundAlert && (
                  <button
                    type="button"
                    onClick={() => handlePlayTone(device)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                    Play alert
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
