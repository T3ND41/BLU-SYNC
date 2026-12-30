import React from 'react';
import {
  BatteryCharging,
  Ear,
  FolderOpen,
  Headphones,
  Minus,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  AlertTriangle,
} from 'lucide-react';
import type { DeviceCapabilities, DeviceComponent, DeviceRecord } from '../engine/types';
import { formatBatteryValue, resolveComponentStatus } from '../engine/batteryEngine';
import {
  formatPlaybackTime,
  type PlaybackState,
} from '../engine/mediaEngine';
import { formatRelativeTime } from './shared';

/** Clean custom SVG illustration of an individual Left or Right earbud pod */
function PodGraphic({
  side,
  percentage,
  isCharging,
  isLow,
}: {
  side: 'left' | 'right' | 'case';
  percentage: number | null;
  isCharging: boolean;
  isLow: boolean;
}) {
  const strokeColor =
    percentage === null
      ? 'stroke-slate-400/50 dark:stroke-slate-500/50'
      : isCharging
        ? 'stroke-emerald-500'
        : isLow
          ? 'stroke-amber-500'
          : 'stroke-blue-500 dark:stroke-sky-400';

  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const dashOffset =
    percentage === null
      ? circumference
      : circumference - (Math.max(0, Math.min(100, percentage)) / 100) * circumference;

  return (
    <div className="relative flex h-24 w-24 items-center justify-center">
      {/* Subtle circular battery gauge ring */}
      <svg className="h-24 w-24 -rotate-90" viewBox="0 0 92 92" aria-hidden="true">
        <circle
          cx="46"
          cy="46"
          r={radius}
          fill="none"
          strokeWidth="4"
          className="stroke-slate-900/10 dark:stroke-white/10"
        />
        <circle
          cx="46"
          cy="46"
          r={radius}
          fill="none"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className={`transition-all duration-300 ${strokeColor}`}
        />
      </svg>

      {/* Pod or case silhouette */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        {side === 'case' ? (
          <svg className="h-11 w-11 text-slate-800 dark:text-slate-100" viewBox="0 0 48 48" fill="none" aria-hidden="true">
            <rect x="8" y="10" width="32" height="28" rx="10" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.8" />
            <path d="M9 21h30" stroke="currentColor" strokeWidth="1.4" strokeOpacity="0.55" />
            <rect x="19" y="18" width="10" height="3.2" rx="1.6" fill="currentColor" fillOpacity="0.45" />
            <circle cx="24" cy="29" r="2" fill={isCharging ? '#10b981' : 'currentColor'} fillOpacity={isCharging ? '1' : '0.45'} />
          </svg>
        ) : (
          <svg
            className={`h-11 w-11 text-slate-800 dark:text-slate-100 ${side === 'right' ? '-scale-x-100' : ''}`}
            viewBox="0 0 48 48"
            fill="none"
            aria-hidden="true"
          >
            {/* Earbud head */}
            <path
              d="M17 12c6.5 0 11 4.2 11 9.5 0 4.6-3.2 8.2-7.5 9.1V40a2.6 2.6 0 0 1-5.2 0V28.4C11.7 26.8 9.5 23.8 9.5 20.5 9.5 15.6 12.6 12 17 12Z"
              fill="currentColor"
              fillOpacity="0.18"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            {/* Acoustic tip */}
            <ellipse cx="29.5" cy="20.5" rx="4.2" ry="5.5" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth="1.5" />
            {/* Sensor dot */}
            <circle cx="17" cy="19.5" r="1.8" fill="currentColor" fillOpacity="0.65" />
          </svg>
        )}
      </div>
    </div>
  );
}

function PodPedestal({
  label,
  side,
  component,
  parentConnected,
  criticalThreshold,
  staleAfterMinutes,
}: {
  label: string;
  side: 'left' | 'right' | 'case';
  component?: DeviceComponent;
  parentConnected: boolean;
  criticalThreshold: number;
  staleAfterMinutes: number;
}) {
  const resolved = component
    ? resolveComponentStatus(component, parentConnected, {
        criticalThreshold,
        staleAfterMinutes,
      })
    : {
        percentage: null,
        status: 'Unavailable' as const,
        stale: false,
        label: 'Unavailable',
      };

  const isCharging = resolved.status === 'Charging' || resolved.status === 'Fully Charged';
  const isLow =
    resolved.percentage !== null &&
    parentConnected &&
    !isCharging &&
    resolved.percentage < (component?.lowBatteryThreshold ?? 20);

  return (
    <div className="glass-inset flex flex-col items-center rounded-2xl p-4 text-center transition-colors">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
        <span>{label}</span>
        {isCharging && (
          <BatteryCharging className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-label="Charging" />
        )}
        {isLow && (
          <AlertTriangle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-label="Low battery" />
        )}
      </div>

      <div className="my-2">
        <PodGraphic
          side={side}
          percentage={resolved.percentage}
          isCharging={isCharging}
          isLow={isLow}
        />
      </div>

      <div
        className={`font-mono text-lg font-semibold tabular-nums ${
          resolved.percentage === null
            ? 'text-slate-500 dark:text-slate-400 text-sm'
            : isCharging
              ? 'text-emerald-700 dark:text-emerald-400'
              : resolved.percentage <= criticalThreshold
                ? 'text-red-700 dark:text-red-400'
                : isLow
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-slate-900 dark:text-slate-100'
        }`}
      >
        {formatBatteryValue(resolved.percentage, resolved.status)}
      </div>

      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
        {resolved.label}
        {component?.lastUpdated ? ` · ${formatRelativeTime(component.lastUpdated)}` : ''}
      </div>
    </div>
  );
}

interface PodsControlDeckProps {
  earbudDevices: DeviceRecord[];
  activePodId: string;
  onSelectPodDevice: (id: string) => void;
  playback: PlaybackState;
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
  onUpdateCapability: (deviceId: string, patch: Partial<DeviceCapabilities>) => void;
  criticalThreshold: number;
  staleAfterMinutes: number;
  isNativeHost?: boolean;
  hasRealAudio?: boolean;
  onLoadAudioFiles?: (files: FileList) => void;
  onNativeVolumeStep?: (delta: 'up' | 'down') => void;
  onConnectBluetooth?: () => void;
}

export function PodsControlDeck({
  earbudDevices,
  activePodId,
  onSelectPodDevice,
  playback,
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
  onUpdateCapability,
  criticalThreshold,
  staleAfterMinutes,
  isNativeHost = false,
  hasRealAudio = false,
  onLoadAudioFiles,
  onNativeVolumeStep,
  onConnectBluetooth,
}: PodsControlDeckProps) {
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const activeDevice =
    earbudDevices.find((d) => d.id === activePodId) ?? earbudDevices[0];
  const track = playback.tracks[playback.currentIndex] ?? playback.tracks[0];
  const hasTrack = Boolean(track);
  const safeDuration = track && track.durationSec > 0 ? track.durationSec : 1;

  const leftComp = activeDevice?.components.find((c) => c.componentType === 'Left Earbud');
  const rightComp = activeDevice?.components.find((c) => c.componentType === 'Right Earbud');
  const caseComp = activeDevice?.components.find((c) => c.componentType === 'Charging Case');
  const isConnected = activeDevice?.connectionState === 'Connected';

  const ancModes: ('Off' | 'ANC' | 'Transparency' | 'Ambient')[] = activeDevice
    ? (['Off', 'ANC', 'Transparency', 'Ambient'] as const).filter(
        (m) =>
          m === 'Off' ||
          (m === 'ANC' && activeDevice.capabilities.anc) ||
          (m === 'Transparency' && activeDevice.capabilities.transparency) ||
          (m === 'Ambient' && activeDevice.capabilities.ambientMode)
      )
    : ['Off'];

  return (
    <section
      aria-label="Pods and media control deck"
      className="grid grid-cols-1 gap-5 xl:grid-cols-12"
    >
      {/* Left: Pods Left, Right & Case frosted panel */}
      <div className="glass-panel-strong rounded-2xl p-5 xl:col-span-7">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {activeDevice?.customLabel || activeDevice?.name || 'Wireless Pods'}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {activeDevice
                ? `${activeDevice.manufacturer} · ${activeDevice.connectionType} · Left, right & case reported independently`
                : isNativeHost
                  ? 'No earbuds with separate Left/Right/Case battery telemetry detected yet.'
                  : 'Connect Bluetooth earbuds or load local audio files to use live controls.'}
            </p>
          </div>
          {!activeDevice && onConnectBluetooth && (
            <button
              type="button"
              onClick={onConnectBluetooth}
              className="glass-inset rounded-xl px-3 py-1.5 text-xs font-medium accent-text hover:bg-white/80 dark:hover:bg-white/15 whitespace-nowrap shrink-0"
            >
              Connect Bluetooth
            </button>
          )}

          {earbudDevices.length > 1 && (
            <div className="glass-inset inline-flex items-center gap-1 rounded-xl p-1">
              {earbudDevices.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onSelectPodDevice(d.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    d.id === activeDevice?.id
                      ? 'bg-white/90 text-slate-900 shadow-sm dark:bg-white/15 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {d.name.split(' ')[0]}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Pods Left / Case / Right pedestals */}
        <div className="mt-4 grid grid-cols-3 gap-3">
          <PodPedestal
            label="Left Pod"
            side="left"
            component={leftComp}
            parentConnected={isConnected}
            criticalThreshold={criticalThreshold}
            staleAfterMinutes={staleAfterMinutes}
          />
          <PodPedestal
            label="Charging Case"
            side="case"
            component={caseComp}
            parentConnected={isConnected}
            criticalThreshold={criticalThreshold}
            staleAfterMinutes={staleAfterMinutes}
          />
          <PodPedestal
            label="Right Pod"
            side="right"
            component={rightComp}
            parentConnected={isConnected}
            criticalThreshold={criticalThreshold}
            staleAfterMinutes={staleAfterMinutes}
          />
        </div>

        {/* Noise control & spatial audio toggles */}
        {activeDevice && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-900/10 pt-3.5 dark:border-white/10">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                <Ear className="h-3.5 w-3.5" aria-hidden="true" />
                Listening mode
              </span>
              <div className="glass-inset inline-flex flex-wrap gap-1 rounded-xl p-1">
                {ancModes.map((mode) => {
                  const active = (activeDevice.capabilities.activeAncMode || 'Off') === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() =>
                        onUpdateCapability(activeDevice.id, { activeAncMode: mode })
                      }
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'accent-bg text-white shadow-sm'
                          : 'text-slate-700 hover:bg-white/40 dark:text-slate-300 dark:hover:bg-white/10'
                      }`}
                    >
                      {mode}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {activeDevice.capabilities.spatialAudio && (
                <span className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300">
                  <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                  Spatial Audio ready
                </span>
              )}
              {activeDevice.capabilities.firmwareVersion && (
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  FW {activeDevice.capabilities.firmwareVersion}
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Right: Translucent Media Transport Deck */}
      <div className="glass-panel-strong flex flex-col justify-between rounded-2xl p-5 xl:col-span-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {isNativeHost
                ? hasTrack
                  ? `${playback.isPlaying ? 'Now playing' : 'Paused'} · ${track.sourceLabel || 'Windows Media'}`
                  : 'Windows media keys ready'
                : hasRealAudio
                  ? `${playback.isPlaying ? 'Playing' : 'Paused'} · Local audio`
                  : hasTrack
                    ? `${playback.isPlaying ? 'Now playing' : 'Paused'} · Demo deck`
                    : 'No audio loaded'}
            </div>
            <h2 className="mt-1 truncate text-lg font-semibold text-slate-900 dark:text-slate-100">
              {hasTrack
                ? track.title
                : isNativeHost
                  ? 'Press Play to control active player'
                  : 'Open audio files to play'}
            </h2>
            <p className="truncate text-xs text-slate-600 dark:text-slate-400">
              {hasTrack
                ? [track.artist, track.album].filter(Boolean).join(' · ') || track.sampleRate
                : isNativeHost
                  ? 'Controls Spotify, YouTube, Chrome, Edge, or VLC via Windows.'
                  : 'Select MP3, WAV, FLAC, or M4A files from your device.'}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5 shrink-0">
            {onLoadAudioFiles && !isNativeHost && (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      onLoadAudioFiles(e.target.files);
                      e.target.value = '';
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="glass-inset inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-medium accent-text hover:bg-white/80 dark:hover:bg-white/15 whitespace-nowrap shrink-0"
                >
                  <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  {hasRealAudio ? 'Add audio' : 'Open audio'}
                </button>
              </>
            )}
            {hasTrack && (
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {track.sampleRate}
              </span>
            )}
          </div>
        </div>

        {/* Scrubber */}
        <div className="mt-5 space-y-1.5">
          <input
            type="range"
            min={0}
            max={safeDuration}
            disabled={!hasTrack || track.durationSec <= 0}
            value={hasTrack ? Math.min(safeDuration, Math.floor(playback.positionSec)) : 0}
            onChange={(e) => onSeekTo(Number(e.target.value))}
            aria-label="Playback position"
            className="h-1.5 w-full cursor-pointer accent-blue-600 disabled:opacity-40"
          />
          <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            <span>{formatPlaybackTime(hasTrack ? playback.positionSec : 0)}</span>
            <span>{formatPlaybackTime(hasTrack ? track.durationSec : 0)}</span>
          </div>
        </div>

        {/* Full transport controls: Shuffle, Skip Back, Back 10s, Play/Pause, Forward 10s, Skip Next, Repeat */}
        <div className="mt-5 flex items-center justify-between gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onToggleShuffle}
            aria-label="Toggle shuffle"
            aria-pressed={playback.shuffle}
            title="Shuffle"
            className={`rounded-xl p-2 transition-colors accent-ring ${
              playback.shuffle
                ? 'accent-soft accent-text'
                : 'text-slate-600 hover:bg-white/60 dark:text-slate-300 dark:hover:bg-white/10'
            }`}
          >
            <Shuffle className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onSkipPrev}
            aria-label="Skip backward to previous track"
            title="Previous track"
            className="glass-inset rounded-xl p-2.5 text-slate-800 transition-colors hover:bg-white/80 accent-ring dark:text-slate-100 dark:hover:bg-white/15"
          >
            <SkipBack className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onSeekBackward}
            aria-label="Rewind 10 seconds"
            title="Back 10s"
            className="glass-inset inline-flex items-center gap-0.5 rounded-xl px-2.5 py-2 text-xs font-mono font-medium text-slate-700 transition-colors hover:bg-white/80 accent-ring dark:text-slate-200 dark:hover:bg-white/15"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>10</span>
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={playback.isPlaying ? 'Pause playback' : 'Play'}
            title={playback.isPlaying ? 'Pause' : 'Play'}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full accent-bg text-white shadow-lg transition-transform hover:scale-[1.03] active:scale-[0.98] accent-ring"
          >
            {playback.isPlaying ? (
              <Pause className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Play className="ml-0.5 h-5 w-5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onSeekForward}
            aria-label="Forward 10 seconds"
            title="Forward 10s"
            className="glass-inset inline-flex items-center gap-0.5 rounded-xl px-2.5 py-2 text-xs font-mono font-medium text-slate-700 transition-colors hover:bg-white/80 accent-ring dark:text-slate-200 dark:hover:bg-white/15"
          >
            <span>10</span>
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onSkipNext}
            aria-label="Skip forward to next track"
            title="Next track"
            className="glass-inset rounded-xl p-2.5 text-slate-800 transition-colors hover:bg-white/80 accent-ring dark:text-slate-100 dark:hover:bg-white/15"
          >
            <SkipForward className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onCycleRepeat}
            aria-label={`Repeat mode: ${playback.repeat}`}
            title={`Repeat: ${playback.repeat}`}
            className={`rounded-xl p-2 transition-colors accent-ring ${
              playback.repeat !== 'off'
                ? 'accent-soft accent-text'
                : 'text-slate-600 hover:bg-white/60 dark:text-slate-300 dark:hover:bg-white/10'
            }`}
          >
            {playback.repeat === 'one' ? (
              <Repeat1 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Repeat className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Volume bar */}
        <div className="mt-5 flex items-center gap-2.5 border-t border-slate-900/10 pt-3.5 dark:border-white/10">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={playback.muted ? 'Unmute playback' : 'Mute playback'}
            className="rounded-lg p-1.5 text-slate-600 hover:bg-white/60 dark:text-slate-300 dark:hover:bg-white/10"
          >
            {playback.muted || (!isNativeHost && playback.volume === 0) ? (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          {isNativeHost && onNativeVolumeStep ? (
            <div className="flex flex-1 items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => onNativeVolumeStep('down')}
                aria-label="Decrease system volume"
                className="glass-inset inline-flex flex-1 items-center justify-center gap-1 rounded-xl py-1.5 text-xs font-medium text-slate-700 hover:bg-white/80 dark:text-slate-200 dark:hover:bg-white/15"
              >
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                Vol
              </button>
              <button
                type="button"
                onClick={() => onNativeVolumeStep('up')}
                aria-label="Increase system volume"
                className="glass-inset inline-flex flex-1 items-center justify-center gap-1 rounded-xl py-1.5 text-xs font-medium text-slate-700 hover:bg-white/80 dark:text-slate-200 dark:hover:bg-white/15"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Vol
              </button>
            </div>
          ) : (
            <>
              <input
                type="range"
                min={0}
                max={100}
                aria-label="Output volume"
                value={playback.muted ? 0 : playback.volume}
                onChange={(e) => onChangeVolume(Number(e.target.value))}
                className="h-1.5 flex-1 cursor-pointer accent-blue-600"
              />
              <span className="w-9 text-right font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                {playback.muted ? 'Mute' : `${playback.volume}%`}
              </span>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
