import React from 'react';
import {
  Bluetooth,
  Pause,
  Play,
  Power,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import type { AppSettings, DeviceRecord, NavSection } from '../engine/types';
import { formatPlaybackTime, type PlaybackState } from '../engine/mediaEngine';
import { CategoryIcon, ComponentBatteryRow } from './shared';

export function QuickBatteryPopup({
  devices,
  settings,
  playback,
  onTogglePlay,
  onSkipPrev,
  onSkipNext,
  onSeekBackward,
  onSeekForward,
  onClose,
  onOpenDevice,
  onOpenBatteryCentre,
}: {
  devices: DeviceRecord[];
  settings: AppSettings;
  playback: PlaybackState;
  onTogglePlay: () => void;
  onSkipPrev: () => void;
  onSkipNext: () => void;
  onSeekBackward: () => void;
  onSeekForward: () => void;
  onClose: () => void;
  onOpenDevice: (id: string) => void;
  onOpenBatteryCentre: () => void;
}) {
  const pinned = devices.filter((d) => d.isFavourite);
  const shown = pinned.length > 0 ? pinned : devices.slice(0, 3);
  const track = playback.tracks[playback.currentIndex] ?? playback.tracks[0];

  return (
    <div
      className="glass-panel-strong fixed bottom-14 right-4 z-50 w-80 overflow-hidden rounded-2xl shadow-2xl"
      role="dialog"
      aria-label="Quick battery popup"
    >
      <div className="flex items-center justify-between border-b border-slate-900/10 px-4 py-3 dark:border-white/10">
        <div>
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Quick Pods &amp; Controls
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Tray favourites · {shown.length} pinned
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close quick battery popup"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-white/60 dark:text-slate-400 dark:hover:bg-white/10"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Compact glass media transport strip */}
      <div className="glass-inset m-3 rounded-xl p-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="min-w-0">
            <div className="truncate font-semibold text-slate-900 dark:text-slate-100">
              {track ? track.title : 'No active media'}
            </div>
            <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {track ? track.artist || track.sourceLabel || 'Local audio' : 'Load audio or play media'}
            </div>
          </div>
          <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
            {formatPlaybackTime(track ? playback.positionSec : 0)}
          </span>
        </div>

        <div className="mt-2.5 flex items-center justify-between gap-1">
          <button
            type="button"
            onClick={onSkipPrev}
            aria-label="Previous track"
            className="rounded-lg p-1.5 text-slate-700 hover:bg-white/60 dark:text-slate-200 dark:hover:bg-white/10"
          >
            <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onSeekBackward}
            aria-label="Rewind 10 seconds"
            className="rounded-lg p-1.5 text-slate-700 hover:bg-white/60 dark:text-slate-200 dark:hover:bg-white/10"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={playback.isPlaying ? 'Pause' : 'Play'}
            className="flex h-8 w-8 items-center justify-center rounded-full accent-bg text-white shadow-sm"
          >
            {playback.isPlaying ? (
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Play className="ml-0.5 h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={onSeekForward}
            aria-label="Forward 10 seconds"
            className="rounded-lg p-1.5 text-slate-700 hover:bg-white/60 dark:text-slate-200 dark:hover:bg-white/10"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onSkipNext}
            aria-label="Next track"
            className="rounded-lg p-1.5 text-slate-700 hover:bg-white/60 dark:text-slate-200 dark:hover:bg-white/10"
          >
            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="max-h-64 divide-y divide-slate-900/10 overflow-y-auto px-4 py-1 dark:divide-white/10">
        {shown.map((device) => (
          <div key={device.id} className="py-2.5">
            <button
              type="button"
              onClick={() => {
                onOpenDevice(device.id);
                onClose();
              }}
              className="flex w-full items-center gap-2 text-left text-xs font-semibold text-slate-900 hover:underline dark:text-slate-100"
            >
              <CategoryIcon category={device.category} className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" />
              <span className="truncate">{device.customLabel || device.name}</span>
            </button>
            <div className="mt-1 pl-5">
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
          </div>
        ))}
      </div>

      <div className="border-t border-slate-900/10 px-4 py-2.5 dark:border-white/10">
        <button
          type="button"
          onClick={() => {
            onOpenBatteryCentre();
            onClose();
          }}
          className="w-full rounded-xl accent-soft py-2 text-xs font-medium accent-text"
        >
          Open Battery Centre
        </button>
      </div>
    </div>
  );
}

export function TrayDesktopOverlay({
  windowState,
  monitoringPaused,
  closeToTrayEnabled,
  devices,
  settings,
  onRestore,
  onNavigate,
  onTogglePause,
  onExit,
  onOpenPopup,
}: {
  windowState: 'open' | 'tray' | 'exited';
  monitoringPaused: boolean;
  closeToTrayEnabled: boolean;
  devices: DeviceRecord[];
  settings: AppSettings;
  onRestore: () => void;
  onNavigate: (section: NavSection) => void;
  onTogglePause: () => void;
  onExit: () => void;
  onOpenPopup: () => void;
}) {
  const connected = devices.filter((d) => d.connectionState === 'Connected').length;

  return (
    <div className="glass-canvas flex min-h-screen flex-col items-center justify-center p-6">
      <div className="glass-panel-strong w-full max-w-md rounded-2xl p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl accent-bg text-white shadow-sm">
            <Bluetooth className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {windowState === 'exited'
                ? 'BlueSync terminated'
                : 'BlueSync is running in the system tray'}
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {windowState === 'exited'
                ? 'Background monitoring stopped cleanly upon explicit Exit.'
                : closeToTrayEnabled
                  ? monitoringPaused
                    ? 'Background monitoring is paused by user.'
                    : `Monitoring ${connected} connected devices quietly in the background.`
                  : 'Main window closed.'}
            </p>
          </div>
        </div>

        {windowState === 'tray' && (
          <div className="glass-inset mt-5 divide-y divide-slate-900/10 overflow-hidden rounded-xl dark:divide-white/10">
            <button
              type="button"
              onClick={onRestore}
              className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-medium text-slate-900 hover:bg-white/50 dark:text-slate-100 dark:hover:bg-white/10"
            >
              Open BlueSync
            </button>
            <button
              type="button"
              onClick={() => {
                onRestore();
                onNavigate('devices');
              }}
              className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs text-slate-700 hover:bg-white/50 dark:text-slate-300 dark:hover:bg-white/10"
            >
              Device Overview
            </button>
            <button
              type="button"
              onClick={onOpenPopup}
              className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs text-slate-700 hover:bg-white/50 dark:text-slate-300 dark:hover:bg-white/10"
            >
              Battery Overview (Quick Popup)
            </button>
            <button
              type="button"
              onClick={() => {
                onRestore();
                onNavigate('discover');
              }}
              className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs text-slate-700 hover:bg-white/50 dark:text-slate-300 dark:hover:bg-white/10"
            >
              Discover Devices
            </button>
            <button
              type="button"
              onClick={() => {
                onRestore();
                onNavigate('settings');
              }}
              className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs text-slate-700 hover:bg-white/50 dark:text-slate-300 dark:hover:bg-white/10"
            >
              Settings
            </button>
            <button
              type="button"
              onClick={onTogglePause}
              className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs text-slate-700 hover:bg-white/50 dark:text-slate-300 dark:hover:bg-white/10"
            >
              <span>{monitoringPaused ? 'Resume Monitoring' : 'Pause Monitoring'}</span>
              {monitoringPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={onExit}
              className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-medium text-red-700 hover:bg-red-500/10 dark:text-red-400"
            >
              <span>Exit</span>
              <Power className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {windowState === 'exited' && (
          <button
            type="button"
            onClick={onRestore}
            className="mt-5 w-full rounded-xl accent-bg py-2.5 text-xs font-medium text-white accent-ring"
          >
            Relaunch BlueSync
          </button>
        )}

        <div className="mt-4 text-[11px] text-slate-500 dark:text-slate-400">
          Configured startup: {settings.startup.startWithWindows ? 'Enabled' : 'Disabled'} · Close to tray:{' '}
          {settings.startup.closeToTray ? 'Enabled' : 'Disabled'}
        </div>
      </div>
    </div>
  );
}
