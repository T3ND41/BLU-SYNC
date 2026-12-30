import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  Bell,
  Bluetooth,
  Compass,
  Database,
  Gamepad2,
  Headphones,
  LayoutDashboard,
  MapPin,
  Menu,
  Minus,
  Package,
  Plug,
  Search,
  Settings as SettingsIcon,
  Usb,
  Workflow,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  AudioEndpoint,
  AutomationHistoryEntry,
  AutomationRule,
  BatteryReadingPoint,
  CompatibilityProfile,
  ConnectionEvent,
  DeviceCapabilities,
  DeviceGroup,
  DeviceRecord,
  DiscoveredCandidate,
  NavSection,
  NotificationItem,
} from './engine/types';
import {
  INITIAL_AUDIO_ENDPOINTS,
  INITIAL_AUTOMATIONS,
  INITIAL_BATTERY_HISTORY,
  INITIAL_COMPATIBILITY_PROFILES,
  INITIAL_CONNECTION_EVENTS,
  INITIAL_DEVICES,
  INITIAL_DISCOVERED,
  INITIAL_GROUPS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PORTS,
  INITIAL_SETTINGS,
} from './engine/seedData';
import {
  alertsToNotifications,
  evaluateBatteryAlerts,
} from './engine/batteryEngine';
import { evaluateAutomations } from './engine/automationEngine';
import {
  advancePlaybackTick,
  createEmptyPlaybackState,
  createInitialPlaybackState,
  cycleRepeatMode,
  seekByOffset,
  skipTrack,
  type PlaybackState,
} from './engine/mediaEngine';
import {
  isWindowsDesktopHost,
  postNativeMessage,
  subscribeNativeMessages,
  type NativeSnapshotPayload,
} from './engine/nativeBridge';
import {
  mapNativeSnapshotToDevices,
  mapNativeSnapshotToPorts,
  scanRealBrowserHardware,
} from './engine/realHardware';
import { DashboardView } from './views/DashboardView';
import { DeviceProfileDrawer, DevicesView } from './views/DevicesView';
import { DiscoverView } from './views/DiscoverView';
import { BatteryCentreView } from './views/BatteryCentreView';
import {
  ControllersView,
  WirelessDevicesView,
} from './views/WirelessAndControllersViews';
import { PortsView } from './views/PortsView';
import {
  AudioCentreView,
  DeviceFinderView,
} from './views/AudioAndFinderViews';
import { HistoryView } from './views/HistoryView';
import {
  AutomationsView,
  CompatibilityView,
} from './views/CompatibilityAndAutomationsViews';
import {
  NotificationsView,
  SettingsView,
} from './views/NotificationsAndSettingsViews';
import { ReleaseCentreView } from './views/ReleaseCentreView';
import {
  QuickBatteryPopup,
  TrayDesktopOverlay,
} from './components/TraySimulation';

const STORAGE_KEY = 'bluesync_workspace_v2';

interface PersistedState {
  devices: DeviceRecord[];
  groups: DeviceGroup[];
  settings: AppSettings;
  profiles: CompatibilityProfile[];
  automations: AutomationRule[];
  automationHistory: AutomationHistoryEntry[];
  notifications: NotificationItem[];
  audioEndpoints: AudioEndpoint[];
  history: BatteryReadingPoint[];
  events: ConnectionEvent[];
}

function loadState(): PersistedState {
  const emptyDefaults: PersistedState = {
    devices: [],
    groups: INITIAL_GROUPS,
    settings: { ...INITIAL_SETTINGS, showSimulatedNotice: false },
    profiles: INITIAL_COMPATIBILITY_PROFILES,
    automations: [],
    automationHistory: [],
    notifications: [],
    audioEndpoints: [],
    history: [],
    events: [],
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyDefaults;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      devices: parsed.devices ?? [],
      groups: parsed.groups ?? INITIAL_GROUPS,
      settings: parsed.settings
        ? {
            ...INITIAL_SETTINGS,
            ...parsed.settings,
            showSimulatedNotice: false,
            startup: { ...INITIAL_SETTINGS.startup, ...parsed.settings.startup },
          }
        : emptyDefaults.settings,
      profiles: parsed.profiles ?? INITIAL_COMPATIBILITY_PROFILES,
      automations: parsed.automations ?? [],
      automationHistory: parsed.automationHistory ?? [],
      notifications: parsed.notifications ?? [],
      audioEndpoints: parsed.audioEndpoints ?? [],
      history: parsed.history ?? [],
      events: parsed.events ?? [],
    };
  } catch {
    return emptyDefaults;
  }
}

const NAV_ITEMS: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'devices', label: 'My Devices', icon: Bluetooth },
  { id: 'discover', label: 'Discover', icon: Compass },
  { id: 'battery', label: 'Battery Centre', icon: BatteryCharging },
  { id: 'wireless', label: 'Wireless Devices', icon: Usb },
  { id: 'ports', label: 'Ports & Connections', icon: Plug },
  { id: 'audio', label: 'Audio Centre', icon: Headphones },
  { id: 'controllers', label: 'Game Controllers', icon: Gamepad2 },
  { id: 'finder', label: 'Device Finder', icon: MapPin },
  { id: 'history', label: 'Device History', icon: Activity },
  { id: 'compatibility', label: 'Compatibility', icon: Database },
  { id: 'automations', label: 'Automations', icon: Workflow },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
  { id: 'release', label: 'Windows Kit', icon: Package },
];

export default function App() {
  const initial = useMemo(() => loadState(), []);
  const [section, setSection] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [globalQuery, setGlobalQuery] = useState('');

  const [devices, setDevices] = useState<DeviceRecord[]>(initial.devices);
  const [groups, setGroups] = useState<DeviceGroup[]>(initial.groups);
  const [settings, setSettings] = useState<AppSettings>(initial.settings);
  const [profiles, setProfiles] = useState<CompatibilityProfile[]>(initial.profiles);
  const [automations, setAutomations] = useState<AutomationRule[]>(initial.automations);
  const [automationHistory, setAutomationHistory] = useState<AutomationHistoryEntry[]>(
    initial.automationHistory
  );
  const [notifications, setNotifications] = useState<NotificationItem[]>(initial.notifications);
  const [audioEndpoints, setAudioEndpoints] = useState<AudioEndpoint[]>(initial.audioEndpoints);
  const [history, setHistory] = useState<BatteryReadingPoint[]>(initial.history);
  const [events, setEvents] = useState<ConnectionEvent[]>(initial.events);
  const [discovered, setDiscovered] = useState<DiscoveredCandidate[]>([]);
  const [ports, setPorts] = useState<import('./engine/types').LaptopPort[]>([]);
  const [hostBattery, setHostBattery] = useState<{ percentage: number; charging: boolean } | null>(null);
  const [usingDemoData, setUsingDemoData] = useState(false);

  const [bluetoothEnabled, setBluetoothEnabled] = useState(true);
  const [isScanning, setIsScanning] = useState(false);
  const [monitoringPaused, setMonitoringPaused] = useState(false);
  const [windowState, setWindowState] = useState<'open' | 'tray' | 'exited'>('open');
  const [quickPopupOpen, setQuickPopupOpen] = useState(false);
  const [activePodId, setActivePodId] = useState('');
  const [playback, setPlayback] = useState<PlaybackState>(() => createEmptyPlaybackState());
  const [nativeSnapshot, setNativeSnapshot] = useState<NativeSnapshotPayload | null>(null);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const blobUrlsRef = React.useRef<string[]>([]);

  const currentTrack = playback.tracks[playback.currentIndex] ?? playback.tracks[0] ?? null;
  const hasRealAudio = playback.tracks.some((t) => Boolean(t.objectUrl));

  const runRealHardwareScan = async () => {
    const scan = await scanRealBrowserHardware();
    setHostBattery(scan.hostBattery);
    setPorts((prev) => {
      // Keep native Windows WMI ports if running inside BlueSync.exe
      if (nativeSnapshot) return prev;
      return scan.ports;
    });
    if (scan.audioEndpoints.length > 0) {
      setAudioEndpoints(scan.audioEndpoints);
    }
    if (scan.devices.length > 0) {
      setDevices((prev) => {
        const realIds = new Set(scan.devices.map((d) => d.id));
        const kept = prev.filter((d) => !realIds.has(d.id));
        return [...scan.devices, ...kept];
      });
    }
  };

  // Subscribe to native Windows Desktop (WebView2) messages when running inside BlueSync.exe
  useEffect(() => {
    if (!isWindowsDesktopHost()) {
      void runRealHardwareScan();
      let cleanupBattery: (() => void) | undefined;
      const nav = navigator as unknown as {
        getBattery?: () => Promise<{
          level: number;
          charging: boolean;
          addEventListener: (ev: string, fn: () => void) => void;
          removeEventListener: (ev: string, fn: () => void) => void;
        }>;
      };
      if (typeof nav.getBattery === 'function') {
        void nav.getBattery().then((bat) => {
          const sync = () => {
            setHostBattery({
              percentage: Math.max(0, Math.min(100, Math.round(bat.level * 100))),
              charging: Boolean(bat.charging),
            });
          };
          sync();
          bat.addEventListener('levelchange', sync);
          bat.addEventListener('chargingchange', sync);
          cleanupBattery = () => {
            bat.removeEventListener('levelchange', sync);
            bat.removeEventListener('chargingchange', sync);
          };
        }).catch(() => {});
      }
      return () => {
        cleanupBattery?.();
      };
    }
    const unsubscribe = subscribeNativeMessages((payload) => {
      if (payload.type === 'NATIVE_SNAPSHOT') {
        const snap = payload as unknown as NativeSnapshotPayload;
        setNativeSnapshot(snap);
        setBluetoothEnabled(snap.radioState === 'On');
        if (snap.laptopBattery.percentage !== null) {
          setHostBattery({
            percentage: snap.laptopBattery.percentage,
            charging: snap.laptopBattery.isCharging,
          });
        }
        setPorts(mapNativeSnapshotToPorts(snap));
        const realBt = mapNativeSnapshotToDevices(snap);
        setDevices(realBt);
        setUsingDemoData(false);
        if (snap.media) {
          if (snap.media.hasSession) {
            setPlayback((prev) => ({
              ...prev,
              tracks: [
                {
                  id: `win-media-${snap.media!.sourceApp || 'active'}`,
                  title: snap.media!.title || 'Active Media',
                  artist: snap.media!.artist || '',
                  album: snap.media!.album || '',
                  durationSec: Math.max(0, Math.round(snap.media!.durationSec)),
                  sampleRate: 'Windows Media Session',
                  sourceLabel: snap.media!.sourceApp
                    ? snap.media!.sourceApp.replace(/\.exe$/i, '').split('!').pop() || 'Windows'
                    : 'Windows',
                },
              ],
              currentIndex: 0,
              isPlaying: snap.media!.isPlaying,
              positionSec: Math.max(0, Math.round(snap.media!.positionSec)),
              shuffle: snap.media!.shuffle,
              repeat: snap.media!.repeat,
            }));
          } else {
            setPlayback((prev) => ({
              ...prev,
              tracks: [],
              currentIndex: 0,
              isPlaying: false,
              positionSec: 0,
            }));
          }
        }
      } else if (payload.type === 'NAVIGATE' && typeof payload.section === 'string') {
        const target = payload.section as NavSection;
        if (NAV_ITEMS.some((i) => i.id === target)) {
          setSection(target);
        }
      }
    });
    postNativeMessage({ type: 'GET_SNAPSHOT' });
    return unsubscribe;
  }, []);

  // Push startup/background settings changes to SQLite & Windows Run registry when hosted
  useEffect(() => {
    if (!isWindowsDesktopHost()) return;
    postNativeMessage({
      type: 'SAVE_SETTINGS',
      settings: settings.startup,
    });
  }, [settings.startup]);

  // Revoke local audio object URLs on unmount
  useEffect(() => {
    return () => {
      blobUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      blobUrlsRef.current = [];
    };
  }, []);

  // Drive real HTML5 <audio> when local audio files are loaded
  useEffect(() => {
    const el = audioRef.current;
    if (!el || isWindowsDesktopHost()) return;
    const url = currentTrack?.objectUrl;
    if (!url) {
      if (el.src) {
        el.pause();
        el.removeAttribute('src');
        el.load();
      }
      return;
    }
    if (el.dataset.trackUrl !== url) {
      el.src = url;
      el.dataset.trackUrl = url;
      el.currentTime = playback.positionSec;
    }
    el.volume = Math.max(0, Math.min(1, playback.muted ? 0 : playback.volume / 100));
    el.muted = playback.muted;
    if (playback.isPlaying) {
      void el.play().catch(() => {
        setPlayback((prev) => ({ ...prev, isPlaying: false }));
      });
    } else {
      el.pause();
    }
  }, [currentTrack?.objectUrl, playback.isPlaying, playback.volume, playback.muted]);

  // Sync MediaSession API so Bluetooth earbud taps & phone lock screens control playback
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || isWindowsDesktopHost()) {
      return;
    }
    const ms = navigator.mediaSession;
    if (currentTrack && typeof MediaMetadata !== 'undefined') {
      ms.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.album,
      });
    }
    const safeSet = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Unsupported action on this browser
      }
    };
    safeSet('play', () => setPlayback((p) => (p.tracks.length ? { ...p, isPlaying: true } : p)));
    safeSet('pause', () => setPlayback((p) => ({ ...p, isPlaying: false })));
    safeSet('previoustrack', () => setPlayback((p) => skipTrack(p, 'prev')));
    safeSet('nexttrack', () => setPlayback((p) => skipTrack(p, 'next')));
    safeSet('seekbackward', (d) => setPlayback((p) => seekByOffset(p, -(d.seekOffset ?? 10))));
    safeSet('seekforward', (d) => setPlayback((p) => seekByOffset(p, d.seekOffset ?? 10)));
    safeSet('seekto', (d) => {
      if (typeof d.seekTime === 'number') {
        const el = audioRef.current;
        if (el && currentTrack?.objectUrl) el.currentTime = d.seekTime;
        setPlayback((p) => ({ ...p, positionSec: Math.round(d.seekTime!) }));
      }
    });
  }, [currentTrack?.id, currentTrack?.title]);

  // Tick playback progress while playing (demo deck or native session estimate)
  useEffect(() => {
    if (!playback.isPlaying || currentTrack?.objectUrl) return;
    const timer = window.setInterval(() => {
      setPlayback((prev) => advancePlaybackTick(prev, 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [playback.isPlaying, currentTrack?.objectUrl]);

  // Persist locally (mirrors local SQLite privacy-first behavior)
  useEffect(() => {
    const payload: PersistedState = {
      devices,
      groups,
      settings,
      profiles,
      automations,
      automationHistory,
      notifications,
      audioEndpoints,
      history,
      events,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    devices,
    groups,
    settings,
    profiles,
    automations,
    automationHistory,
    notifications,
    audioEndpoints,
    history,
    events,
  ]);

  // Apply light / dark / system theme and accent attribute on <html>
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const prefersDark =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches;
      const useDark =
        settings.theme === 'dark' || (settings.theme === 'system' && prefersDark);
      root.classList.toggle('dark', useDark);
      root.setAttribute('data-accent', settings.accent);
    };
    apply();
    if (settings.theme === 'system' && typeof window !== 'undefined') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [settings.theme, settings.accent]);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const selectedDevice = devices.find((d) => d.id === selectedDeviceId) ?? null;

  const appendEvent = (
    deviceId: string,
    deviceName: string,
    eventType: ConnectionEvent['eventType'],
    detail: string
  ) => {
    setEvents((prev) => [
      {
        id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        deviceId,
        deviceName,
        eventType,
        detail,
        timestamp: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  const handleRefreshReadings = () => {
    const nowIso = new Date().toISOString();
    const newPoints: BatteryReadingPoint[] = [];

    const nextDevices: DeviceRecord[] = devices.map((d) => {
      if (d.connectionState !== 'Connected') return d;
      const isBluetooth =
        d.connectionType === 'Bluetooth LE' || d.connectionType === 'Bluetooth Classic';
      if (isBluetooth && !bluetoothEnabled) return d;

      return {
        ...d,
        lastDetectedAt: nowIso,
        components: d.components.map((c) => {
          if (!c.isAvailable || c.batteryPercentage === null) return c;
          const delta = c.chargingStatus === 'Charging' ? 1 : 0;
          const nextPct = Math.max(0, Math.min(100, c.batteryPercentage + delta));
          newPoints.push({
            id: `bh-${Date.now().toString(36)}-${c.componentId}`,
            deviceId: d.id,
            componentId: c.componentId,
            componentName: `${d.customLabel || d.name} · ${c.componentName}`,
            percentage: nextPct,
            chargingStatus: c.chargingStatus,
            timestamp: nowIso,
          });
          const nextStatus =
            nextPct === 100 && c.chargingStatus === 'Charging'
              ? ('Fully Charged' as const)
              : c.chargingStatus === 'Charging'
                ? ('Charging' as const)
                : ('Discharging' as const);
          return {
            ...c,
            batteryPercentage: nextPct,
            batteryStatus: nextStatus,
            lastUpdated: nowIso,
            isStale: false,
          };
        }),
      };
    });

    setDevices(nextDevices);
    if (newPoints.length > 0) {
      setHistory((prev) => [...prev, ...newPoints].slice(-200));
    }

    const activeAlerts = evaluateBatteryAlerts(nextDevices, {
      criticalThreshold: settings.startup.criticalBatteryThreshold,
      staleAfterMinutes: settings.startup.staleAfterMinutes,
    });
    const additions = alertsToNotifications(activeAlerts, notifications, nowIso);
    if (additions.length > 0) {
      setNotifications((prev) => [...additions, ...prev]);
    }
    if (isWindowsDesktopHost()) {
      postNativeMessage({ type: 'GET_SNAPSHOT' });
    } else {
      void runRealHardwareScan();
    }
  };

  const handleUpdateDeviceCapability = (
    deviceId: string,
    patch: Partial<DeviceCapabilities>
  ) => {
    setDevices((prev) =>
      prev.map((d) =>
        d.id === deviceId ? { ...d, capabilities: { ...d.capabilities, ...patch } } : d
      )
    );
  };

  const handleToggleBluetooth = () => {
    if (isWindowsDesktopHost()) {
      const next = !bluetoothEnabled;
      postNativeMessage({ type: 'SET_BLUETOOTH_RADIO', enabled: next });
      setBluetoothEnabled(next);
      appendEvent(
        'sys-bt-radio',
        'Bluetooth Radio',
        next ? 'Connected' : 'Disconnected',
        next ? 'Requested Windows Bluetooth radio ON' : 'Requested Windows Bluetooth radio OFF'
      );
      return;
    }
    setBluetoothEnabled((prev) => {
      const next = !prev;
      appendEvent(
        'sys-bt-radio',
        'Bluetooth Radio',
        next ? 'Connected' : 'Disconnected',
        next ? 'Bluetooth toggle updated (browser cannot switch OS Bluetooth radio)' : 'Bluetooth toggle updated (browser cannot switch OS Bluetooth radio)'
      );
      return next;
    });
  };

  const handleLoadAudioFiles = (files: FileList) => {
    const added = Array.from(files).map((file, idx) => {
      const url = URL.createObjectURL(file);
      blobUrlsRef.current.push(url);
      const cleanName = file.name.replace(/\.[^.]+$/, '');
      return {
        id: `local-${Date.now()}-${idx}`,
        title: cleanName,
        artist: 'Local audio file',
        album: file.type || 'Audio',
        durationSec: 0,
        sampleRate: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
        objectUrl: url,
        sourceLabel: 'Local file',
      };
    });
    if (added.length === 0) return;
    setPlayback((prev) => {
      const existingReal = prev.tracks.filter((t) => Boolean(t.objectUrl));
      const nextTracks = [...existingReal, ...added];
      return {
        ...prev,
        tracks: nextTracks,
        currentIndex: existingReal.length,
        isPlaying: true,
        positionSec: 0,
      };
    });
  };

  const sendNativeMedia = (command: string, value?: number) => {
    postNativeMessage(value !== undefined ? { type: 'MEDIA_COMMAND', command, value } : { type: 'MEDIA_COMMAND', command });
  };

  const playbackTransport = {
    onTogglePlay: () => {
      if (isWindowsDesktopHost()) {
        sendNativeMedia('PLAY_PAUSE');
        setPlayback((p) => ({ ...p, isPlaying: !p.isPlaying }));
        return;
      }
      setPlayback((p) => (p.tracks.length > 0 ? { ...p, isPlaying: !p.isPlaying } : p));
    },
    onSkipPrev: () => {
      if (isWindowsDesktopHost()) {
        sendNativeMedia('PREV');
        return;
      }
      setPlayback((p) => {
        const next = skipTrack(p, 'prev');
        if (audioRef.current && next.tracks[next.currentIndex]?.objectUrl) {
          audioRef.current.currentTime = next.positionSec;
        }
        return next;
      });
    },
    onSkipNext: () => {
      if (isWindowsDesktopHost()) {
        sendNativeMedia('NEXT');
        return;
      }
      setPlayback((p) => {
        const next = skipTrack(p, 'next');
        if (audioRef.current && next.tracks[next.currentIndex]?.objectUrl) {
          audioRef.current.currentTime = next.positionSec;
        }
        return next;
      });
    },
    onSeekBackward: () => {
      if (isWindowsDesktopHost()) {
        sendNativeMedia('SEEK_BY', -10);
        setPlayback((p) => seekByOffset(p, -10));
        return;
      }
      setPlayback((p) => {
        const next = seekByOffset(p, -10);
        if (audioRef.current && next.tracks[next.currentIndex]?.objectUrl) {
          audioRef.current.currentTime = next.positionSec;
        }
        return next;
      });
    },
    onSeekForward: () => {
      if (isWindowsDesktopHost()) {
        sendNativeMedia('SEEK_BY', 10);
        setPlayback((p) => seekByOffset(p, 10));
        return;
      }
      setPlayback((p) => {
        const next = seekByOffset(p, 10);
        if (audioRef.current && next.tracks[next.currentIndex]?.objectUrl) {
          audioRef.current.currentTime = next.positionSec;
        }
        return next;
      });
    },
  };

  const renderQuickPopup = (restoreWindow: boolean) =>
    quickPopupOpen ? (
      <QuickBatteryPopup
        devices={devices}
        settings={settings}
        playback={playback}
        {...playbackTransport}
        onClose={() => setQuickPopupOpen(false)}
        onOpenDevice={(id) => {
          if (restoreWindow) setWindowState('open');
          setSelectedDeviceId(id);
        }}
        onOpenBatteryCentre={() => {
          if (restoreWindow) setWindowState('open');
          setSection('battery');
        }}
      />
    ) : null;

  const handlePairCandidate = (candidate: DiscoveredCandidate) => {
    const nowIso = new Date().toISOString();
    const newId = `dev-paired-${Date.now()}`;
    const newDevice: DeviceRecord = {
      id: newId,
      name: candidate.name,
      manufacturer: candidate.manufacturer,
      model: candidate.category,
      category: candidate.category,
      connectionType: candidate.connectionType,
      connectionState: 'Connected',
      bluetoothId: candidate.bluetoothId,
      deviceClass: candidate.category,
      rssiDbm: candidate.rssiDbm,
      isPaired: true,
      isFavourite: false,
      isSimulated: candidate.isSimulated,
      services: candidate.services,
      lastDetectedAt: nowIso,
      lastConnectedAt: nowIso,
      integrationProvider:
        candidate.connectionType === 'USB 2.4 GHz Receiver'
          ? 'USB HID Receiver Provider'
          : 'Standard Bluetooth GATT Provider',
      supportStatus: 'Partially Supported',
      groupIds: [],
      components: [
        {
          componentId: `cmp-${newId}`,
          parentDeviceId: newId,
          componentName: `${candidate.category} Battery`,
          componentType: candidate.category === 'Controller' ? 'Controller' : 'Shared Device',
          batteryPercentage: 82,
          batteryStatus: 'Discharging',
          chargingStatus: 'Discharging',
          connectionStatus: 'Connected',
          lastUpdated: nowIso,
          batterySource: 'Standard Bluetooth Battery Service (0x180F)',
          isAvailable: true,
          isStale: false,
          manufacturer: candidate.manufacturer,
          model: candidate.name,
          componentIdentifier: candidate.bluetoothId,
          lowBatteryThreshold: 20,
          notificationsEnabled: true,
        },
      ],
      capabilities: {
        anc: false,
        transparency: false,
        ambientMode: false,
        equalizer: false,
        spatialAudio: false,
        wearDetection: false,
        touchControls: false,
        soundAlert: candidate.services.some((s) => s.includes('Alert')),
      },
    };
    setDevices((prev) => [newDevice, ...prev]);
    setDiscovered((prev) => prev.filter((c) => c.id !== candidate.id));
    appendEvent(newId, candidate.name, 'Paired', `Paired via ${candidate.connectionType}`);
    setSection('devices');
  };

  const handleAddRealWebDevice = (
    name: string,
    id: string,
    batteryPct: number | null
  ) => {
    const nowIso = new Date().toISOString();
    const newId = `dev-webbt-${Date.now()}`;
    const dev: DeviceRecord = {
      id: newId,
      name,
      manufacturer: 'Web Bluetooth Device',
      model: 'BLE Peripheral',
      category: 'Accessory',
      connectionType: 'Bluetooth LE',
      connectionState: 'Connected',
      bluetoothId: id,
      deviceClass: 'Browser Bluetooth LE',
      rssiDbm: null,
      isPaired: true,
      isFavourite: true,
      isSimulated: false,
      services: batteryPct !== null ? ['0x180F Battery'] : ['GATT Connected'],
      lastDetectedAt: nowIso,
      lastConnectedAt: nowIso,
      integrationProvider: 'Browser Web Bluetooth API',
      supportStatus: batteryPct !== null ? 'Partially Supported' : 'Basic Detection',
      groupIds: [],
      components: [
        {
          componentId: `cmp-${newId}`,
          parentDeviceId: newId,
          componentName: 'Main Battery',
          componentType: 'Shared Device',
          batteryPercentage: batteryPct,
          batteryStatus: batteryPct !== null ? 'Available' : 'Unsupported',
          chargingStatus: 'Unknown',
          connectionStatus: 'Connected',
          lastUpdated: batteryPct !== null ? nowIso : null,
          batterySource:
            batteryPct !== null
              ? 'Standard Bluetooth Battery Service (0x180F)'
              : 'Unavailable',
          isAvailable: batteryPct !== null,
          isStale: false,
          manufacturer: 'Web Bluetooth',
          model: name,
          componentIdentifier: id,
          lowBatteryThreshold: 20,
          notificationsEnabled: true,
        },
      ],
      capabilities: {
        anc: false,
        transparency: false,
        ambientMode: false,
        equalizer: false,
        spatialAudio: false,
        wearDetection: false,
        touchControls: false,
        soundAlert: false,
      },
    };
    setDevices((prev) => {
      const existing = prev.find((d) => d.bluetoothId === id && d.integrationProvider === 'Browser Web Bluetooth API');
      if (existing) {
        return prev.map((d) =>
          d.id === existing.id
            ? {
                ...dev,
                id: existing.id,
                components: dev.components.map((c) => ({
                  ...c,
                  componentId: existing.components[0]?.componentId ?? c.componentId,
                  parentDeviceId: existing.id,
                })),
              }
            : d
        );
      }
      return [dev, ...prev];
    });
    appendEvent(newId, name, 'Paired', `Connected via live browser Web Bluetooth API${batteryPct !== null ? ` (${batteryPct}%)` : ''}`);
  };

  const handleCloseWindow = () => {
    if (settings.startup.closeToTray && settings.startup.enableBackgroundMonitoring) {
      setWindowState('tray');
    } else {
      setWindowState('exited');
    }
  };

  if (windowState !== 'open') {
    return (
      <>
        <TrayDesktopOverlay
          windowState={windowState}
          monitoringPaused={monitoringPaused}
          closeToTrayEnabled={settings.startup.closeToTray}
          devices={devices}
          settings={settings}
          onRestore={() => setWindowState('open')}
          onNavigate={(target) => {
            setSection(target);
            setWindowState('open');
          }}
          onTogglePause={() => setMonitoringPaused((p) => !p)}
          onExit={() => setWindowState('exited')}
          onOpenPopup={() => setQuickPopupOpen(true)}
        />
        {renderQuickPopup(true)}
      </>
    );
  }

  return (
    <div className="glass-canvas flex min-h-screen text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="glass-sidebar sticky top-0 hidden h-screen w-60 shrink-0 flex-col lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-900/10 px-5 dark:border-white/10">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg accent-bg text-white">
            <Bluetooth className="h-4 w-4" aria-hidden="true" />
          </div>
          <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
            BlueSync
          </span>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 space-y-0.5 overflow-y-auto p-3">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = section === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors whitespace-nowrap shrink-0 accent-ring ${
                  active
                    ? 'accent-soft accent-text'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{label}</span>
                </span>
                {id === 'notifications' && unreadCount > 0 && (
                  <span className="font-mono text-[11px] font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                    {unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-3 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setQuickPopupOpen((v) => !v)}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap shrink-0"
          >
            <BatteryCharging className="h-3.5 w-3.5" aria-hidden="true" />
            Quick Battery Popup
          </button>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-slate-950/50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
        >
          <div className="flex h-full w-64 flex-col bg-white dark:bg-[#0f1623]">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
              <span className="text-base font-bold text-slate-900 dark:text-slate-100">BlueSync</span>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-0.5 overflow-y-auto p-3">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setSection(id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                    section === id
                      ? 'accent-soft accent-text'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {label}
                  </span>
                  {id === 'notifications' && unreadCount > 0 && (
                    <span className="font-mono text-xs tabular-nums text-amber-700 dark:text-amber-400">
                      {unreadCount}
                    </span>
                  )}
                </button>
              ))}
            </nav>
          </div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} aria-hidden="true" />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="glass-topbar sticky top-0 z-20 flex h-16 items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-700 hover:bg-white/60 lg:hidden dark:text-slate-200 dark:hover:bg-white/10"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              <input
                type="search"
                aria-label="Search devices, components, or models"
                value={globalQuery}
                onChange={(e) => {
                  setGlobalQuery(e.target.value);
                  if (e.target.value && section !== 'devices') {
                    setSection('devices');
                  }
                }}
                placeholder="Search devices, components, or models…"
                className="glass-inset w-full rounded-xl py-1.5 pl-9 pr-3 text-sm text-slate-900 accent-ring dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              aria-label="Open Quick Battery Popup"
              onClick={() => setQuickPopupOpen((v) => !v)}
              className="glass-inset inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-white/80 dark:text-slate-100 dark:hover:bg-white/15 whitespace-nowrap shrink-0"
            >
              <BatteryCharging className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Tray Battery</span>
            </button>
            <button
              type="button"
              aria-label="Minimize to system tray"
              title="Minimize to system tray"
              onClick={() => setWindowState('tray')}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label={settings.startup.closeToTray ? 'Close window to tray' : 'Exit BlueSync'}
              title={settings.startup.closeToTray ? 'Close to tray (keeps monitoring)' : 'Exit'}
              onClick={handleCloseWindow}
              className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/30"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Honest live hardware / installer bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-100/80 px-4 py-1.5 text-xs text-slate-600 sm:px-6 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
          <span>
            {nativeSnapshot ? (
              <>
                <strong className="font-medium text-emerald-700 dark:text-emerald-400">Live Windows Host</strong> — displaying real WMI ports &amp; Bluetooth hardware from this PC.
              </>
            ) : usingDemoData ? (
              <>
                Showing <strong className="font-medium text-amber-700 dark:text-amber-400">sample demo data</strong> (you enabled preview samples).
              </>
            ) : (
              <>
                <strong className="font-medium text-slate-800 dark:text-slate-200">Real-hardware mode</strong> — fake readings removed. Browsers cannot scan Bluetooth/USB automatically; connect real devices in Discover/Ports or install BlueSync for Windows.
              </>
            )}
          </span>
          <div className="flex items-center gap-3">
            {!nativeSnapshot && (
              <button
                type="button"
                onClick={() => {
                  if (usingDemoData) {
                    setUsingDemoData(false);
                    setDevices([]);
                    setPorts([]);
                    setDiscovered([]);
                    setHistory([]);
                    setEvents([]);
                    setNotifications([]);
                    setAudioEndpoints([]);
                    setPlayback((prev) =>
                      prev.tracks.some((t) => Boolean(t.objectUrl)) ? prev : createEmptyPlaybackState()
                    );
                    void runRealHardwareScan();
                  } else {
                    setUsingDemoData(true);
                    setDevices(INITIAL_DEVICES);
                    setPorts(INITIAL_PORTS);
                    setDiscovered(INITIAL_DISCOVERED);
                    setHistory(INITIAL_BATTERY_HISTORY);
                    setEvents(INITIAL_CONNECTION_EVENTS);
                    setNotifications(INITIAL_NOTIFICATIONS);
                    setAudioEndpoints(INITIAL_AUDIO_ENDPOINTS);
                    setAutomations(INITIAL_AUTOMATIONS);
                    setActivePodId('dev-earbuds-3comp');
                    setPlayback((prev) =>
                      prev.tracks.some((t) => Boolean(t.objectUrl)) ? prev : createInitialPlaybackState()
                    );
                  }
                }}
                className="font-medium text-slate-700 hover:underline dark:text-slate-300 whitespace-nowrap shrink-0"
              >
                {usingDemoData ? 'Clear sample data' : 'Load sample demo'}
              </button>
            )}
            <a
              href="/downloads/BlueSync-Setup.exe"
              download="BlueSync-Setup.exe"
              className="font-medium accent-text hover:underline whitespace-nowrap shrink-0"
            >
              Download BlueSync-Setup.exe (52.4 MB)
            </a>
          </div>
        </div>

        {/* Active View */}
        <main className="mx-auto w-full max-w-[1320px] flex-1 p-4 sm:p-6">
          {section === 'dashboard' && (
            <DashboardView
              devices={devices}
              discovered={discovered}
              events={events}
              bluetoothEnabled={bluetoothEnabled}
              monitoringPaused={monitoringPaused}
              settings={settings}
              activePodId={activePodId}
              playback={playback}
              hostBattery={hostBattery}
              isNativeHost={Boolean(nativeSnapshot)}
              hasRealAudio={hasRealAudio}
              onLoadAudioFiles={handleLoadAudioFiles}
              onNativeVolumeStep={(delta) => sendNativeMedia(delta === 'up' ? 'VOLUME_UP' : 'VOLUME_DOWN')}
              onSelectPodDevice={setActivePodId}
              {...playbackTransport}
              onSeekTo={(pos) => {
                if (isWindowsDesktopHost()) {
                  sendNativeMedia('SEEK_TO', pos);
                } else if (audioRef.current && currentTrack?.objectUrl) {
                  audioRef.current.currentTime = pos;
                }
                setPlayback((p) => ({ ...p, positionSec: pos }));
              }}
              onToggleShuffle={() => {
                if (isWindowsDesktopHost()) sendNativeMedia('SHUFFLE');
                setPlayback((p) => ({ ...p, shuffle: !p.shuffle }));
              }}
              onCycleRepeat={() => {
                if (isWindowsDesktopHost()) sendNativeMedia('REPEAT');
                setPlayback((p) => ({ ...p, repeat: cycleRepeatMode(p.repeat) }));
              }}
              onChangeVolume={(vol) => setPlayback((p) => ({ ...p, volume: vol, muted: vol === 0 }))}
              onToggleMute={() => {
                if (isWindowsDesktopHost()) sendNativeMedia('MUTE');
                setPlayback((p) => ({ ...p, muted: !p.muted }));
              }}
              onUpdateDeviceCapability={handleUpdateDeviceCapability}
              onToggleBluetooth={handleToggleBluetooth}
              onRefreshReadings={handleRefreshReadings}
              onNavigate={setSection}
              onSelectDevice={setSelectedDeviceId}
            />
          )}

          {section === 'devices' && (
            <DevicesView
              devices={devices}
              groups={groups}
              settings={settings}
              globalQuery={globalQuery}
              onSelectDevice={setSelectedDeviceId}
              onToggleFavourite={(id) =>
                setDevices((prev) =>
                  prev.map((d) => (d.id === id ? { ...d, isFavourite: !d.isFavourite } : d))
                )
              }
              onCreateGroup={(name, description) =>
                setGroups((prev) => [
                  ...prev,
                  { id: `grp-${Date.now()}`, name, description, isSmart: false },
                ])
              }
            />
          )}

          {section === 'discover' && (
            <DiscoverView
              discovered={discovered}
              isScanning={isScanning}
              onStartScan={() => {
                setIsScanning(true);
                if (isWindowsDesktopHost()) {
                  postNativeMessage({ type: 'GET_SNAPSHOT' });
                } else {
                  void runRealHardwareScan();
                }
              }}
              onStopScan={() => setIsScanning(false)}
              onRefresh={() => {
                if (usingDemoData) {
                  setDiscovered([...INITIAL_DISCOVERED]);
                } else if (isWindowsDesktopHost()) {
                  postNativeMessage({ type: 'GET_SNAPSHOT' });
                } else {
                  void runRealHardwareScan();
                }
              }}
              onPairCandidate={handlePairCandidate}
              onAddRealWebDevice={handleAddRealWebDevice}
            />
          )}

          {section === 'battery' && (
            <BatteryCentreView
              devices={devices}
              settings={settings}
              onSelectDevice={setSelectedDeviceId}
              onToggleFavourite={(id) =>
                setDevices((prev) =>
                  prev.map((d) => (d.id === id ? { ...d, isFavourite: !d.isFavourite } : d))
                )
              }
              onOpenQuickPopup={() => setQuickPopupOpen(true)}
            />
          )}

          {section === 'wireless' && (
            <WirelessDevicesView
              devices={devices}
              settings={settings}
              onSelectDevice={setSelectedDeviceId}
            />
          )}

          {section === 'ports' && (
            <PortsView
              ports={ports}
              devices={devices}
              bluetoothEnabled={bluetoothEnabled}
              settings={settings}
              nativeSnapshot={nativeSnapshot}
              onSelectDevice={setSelectedDeviceId}
              onRefresh={handleRefreshReadings}
              onAddRealWebDevice={handleAddRealWebDevice}
            />
          )}

          {section === 'audio' && (
            <AudioCentreView
              endpoints={audioEndpoints}
              devices={devices}
              onSetDefault={(id) => {
                const target = audioEndpoints.find((e) => e.id === id);
                if (!target) return;
                setAudioEndpoints((prev) =>
                  prev.map((e) =>
                    e.direction === target.direction ? { ...e, isDefault: e.id === id } : e
                  )
                );
              }}
              onUpdateVolume={(id, volume) =>
                setAudioEndpoints((prev) =>
                  prev.map((e) => (e.id === id ? { ...e, volume, muted: volume === 0 } : e))
                )
              }
              onToggleMute={(id) =>
                setAudioEndpoints((prev) =>
                  prev.map((e) => (e.id === id ? { ...e, muted: !e.muted } : e))
                )
              }
              onUpdateDeviceCapability={handleUpdateDeviceCapability}
            />
          )}

          {section === 'controllers' && (
            <ControllersView
              devices={devices}
              settings={settings}
              onSelectDevice={setSelectedDeviceId}
            />
          )}

          {section === 'finder' && (
            <DeviceFinderView
              devices={devices}
              onTriggerAlert={(device) =>
                appendEvent(device.id, device.name, 'Discovered', 'Sound alert chime sent')
              }
            />
          )}

          {section === 'history' && (
            <HistoryView
              devices={devices}
              history={history}
              events={events}
              settings={settings}
            />
          )}

          {section === 'compatibility' && (
            <CompatibilityView
              profiles={profiles}
              onImportProfile={(profile) => setProfiles((prev) => [profile, ...prev])}
            />
          )}

          {section === 'automations' && (
            <AutomationsView
              rules={automations}
              history={automationHistory}
              devices={devices}
              onToggleRule={(id, enabled) =>
                setAutomations((prev) =>
                  prev.map((r) => (r.id === id ? { ...r, enabled } : r))
                )
              }
              onAddRule={(rule) =>
                setAutomations((prev) => [
                  { ...rule, id: `rule-${Date.now()}`, createdAt: new Date().toISOString() },
                  ...prev,
                ])
              }
              onDeleteRule={(id) =>
                setAutomations((prev) => prev.filter((r) => r.id !== id))
              }
              onRunEvaluation={() => {
                const nowTime = new Date().toTimeString().slice(0, 5);
                const ran = evaluateAutomations(automations, devices, {
                  currentHHMM: nowTime,
                  quietHoursStart: settings.startup.quietHoursStart,
                  quietHoursEnd: settings.startup.quietHoursEnd,
                  criticalThreshold: settings.startup.criticalBatteryThreshold,
                });
                setAutomationHistory((prev) => [...ran, ...prev]);
              }}
            />
          )}

          {section === 'notifications' && (
            <NotificationsView
              notifications={notifications}
              onMarkAllRead={() =>
                setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
              }
              onMarkRead={(id) =>
                setNotifications((prev) =>
                  prev.map((n) => (n.id === id ? { ...n, read: true } : n))
                )
              }
              onClearAll={() => setNotifications([])}
              onSelectDevice={setSelectedDeviceId}
            />
          )}

          {section === 'settings' && (
            <SettingsView
              settings={settings}
              onUpdateSettings={(patch) =>
                setSettings((prev) => ({ ...prev, ...patch }))
              }
              onExportSettings={() => {
                const blob = new Blob([JSON.stringify(settings, null, 2)], {
                  type: 'application/json',
                });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'bluesync-settings.json';
                a.click();
                URL.revokeObjectURL(url);
              }}
              onResetAllData={() => {
                localStorage.removeItem(STORAGE_KEY);
                setUsingDemoData(false);
                setDevices([]);
                setPorts([]);
                setGroups(INITIAL_GROUPS);
                setSettings({ ...INITIAL_SETTINGS, showSimulatedNotice: false });
                setProfiles(INITIAL_COMPATIBILITY_PROFILES);
                setAutomations([]);
                setAutomationHistory([]);
                setNotifications([]);
                setAudioEndpoints([]);
                setHistory([]);
                setEvents([]);
                setDiscovered([]);
                void runRealHardwareScan();
              }}
              onTestMinimizeToTray={() => setWindowState('tray')}
            />
          )}

          {section === 'release' && <ReleaseCentreView />}
        </main>
      </div>

      {/* Device Profile Drawer */}
      {selectedDevice && (
        <DeviceProfileDrawer
          device={selectedDevice}
          groups={groups}
          settings={settings}
          onClose={() => setSelectedDeviceId(null)}
          onRename={(id, customLabel) =>
            setDevices((prev) =>
              prev.map((d) => (d.id === id ? { ...d, customLabel } : d))
            )
          }
          onToggleFavourite={(id) =>
            setDevices((prev) =>
              prev.map((d) => (d.id === id ? { ...d, isFavourite: !d.isFavourite } : d))
            )
          }
          onToggleGroup={(deviceId, groupId) =>
            setDevices((prev) =>
              prev.map((d) => {
                if (d.id !== deviceId) return d;
                const has = d.groupIds.includes(groupId);
                return {
                  ...d,
                  groupIds: has
                    ? d.groupIds.filter((g) => g !== groupId)
                    : [...d.groupIds, groupId],
                };
              })
            )
          }
          onUpdateComponentThreshold={(deviceId, componentId, threshold, enabled) =>
            setDevices((prev) =>
              prev.map((d) =>
                d.id === deviceId
                  ? {
                      ...d,
                      components: d.components.map((c) =>
                        c.componentId === componentId
                          ? {
                              ...c,
                              lowBatteryThreshold: threshold,
                              notificationsEnabled: enabled,
                            }
                          : c
                      ),
                    }
                  : d
              )
            )
          }
          onToggleConnection={(deviceId) => {
            const target = devices.find((d) => d.id === deviceId);
            if (!target) return;
            const nextState =
              target.connectionState === 'Connected' ? 'Disconnected' : 'Connected';
            const nowIso = new Date().toISOString();
            setDevices((prev) =>
              prev.map((d) =>
                d.id === deviceId
                  ? {
                      ...d,
                      connectionState: nextState,
                      lastDetectedAt: nowIso,
                      lastConnectedAt: nextState === 'Connected' ? nowIso : d.lastConnectedAt,
                      components: d.components.map((c) => ({
                        ...c,
                        connectionStatus: nextState,
                        isStale: nextState === 'Disconnected' ? true : false,
                        lastUpdated: nextState === 'Connected' && c.isAvailable ? nowIso : c.lastUpdated,
                      })),
                    }
                  : d
              )
            );
            appendEvent(
              deviceId,
              target.name,
              nextState === 'Connected' ? 'Connected' : 'Disconnected',
              `Simulated state change to ${nextState}`
            );
          }}
          onRemoveDevice={(deviceId) => {
            setDevices((prev) => prev.filter((d) => d.id !== deviceId));
          }}
        />
      )}

      {/* Quick Battery Popup */}
      {renderQuickPopup(false)}

      {/* Hidden real audio player for local browser playback */}
      <audio
        ref={audioRef}
        onLoadedMetadata={(e) => {
          const dur = e.currentTarget.duration;
          if (Number.isFinite(dur) && dur > 0) {
            setPlayback((prev) => ({
              ...prev,
              tracks: prev.tracks.map((t, i) =>
                i === prev.currentIndex ? { ...t, durationSec: Math.round(dur) } : t
              ),
            }));
          }
        }}
        onTimeUpdate={(e) => {
          const pos = Math.floor(e.currentTarget.currentTime);
          setPlayback((prev) => (prev.positionSec === pos ? prev : { ...prev, positionSec: pos }));
        }}
        onEnded={() => {
          setPlayback((prev) => {
            if (prev.repeat === 'one') {
              if (audioRef.current) {
                audioRef.current.currentTime = 0;
                void audioRef.current.play().catch(() => {});
              }
              return { ...prev, positionSec: 0, isPlaying: true };
            }
            if (prev.repeat === 'all' || prev.shuffle || prev.currentIndex < prev.tracks.length - 1) {
              return { ...skipTrack({ ...prev, positionSec: 0 }, 'next'), isPlaying: true };
            }
            return { ...prev, isPlaying: false };
          });
        }}
      />
    </div>
  );
}
