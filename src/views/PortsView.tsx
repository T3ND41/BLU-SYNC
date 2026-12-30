import React, { useEffect, useState } from 'react';
import {
  Bluetooth,
  Cable,
  Cpu,
  Headphones,
  Info,
  Monitor,
  Plug,
  RefreshCw,
  Usb,
  Wifi,
  Zap,
} from 'lucide-react';
import type {
  AppSettings,
  DeviceRecord,
  LaptopPort,
  PortKind,
} from '../engine/types';
import {
  BatteryToneText,
  CategoryIcon,
  SectionHeader,
} from '../components/shared';
import { resolveComponentStatus } from '../engine/batteryEngine';
import type { NativeSnapshotPayload } from '../engine/nativeBridge';

interface LiveProbeItem {
  id: string;
  source: 'WebUSB' | 'WebHID' | 'Web Serial' | 'Web Bluetooth' | 'Battery API' | 'Network API';
  label: string;
  detail: string;
  timestamp: string;
}

interface NavigatorProbes {
  usb?: {
    getDevices: () => Promise<Array<{ productName?: string; manufacturerName?: string; vendorId: number; productId: number }>>;
    requestDevice: (opts: { filters: Array<Record<string, unknown>> }) => Promise<{ productName?: string; manufacturerName?: string; vendorId: number; productId: number }>;
  };
  hid?: {
    getDevices: () => Promise<Array<{ productName?: string; vendorId: number; productId: number }>>;
    requestDevice: (opts: { filters: Array<Record<string, unknown>> }) => Promise<Array<{ productName?: string; vendorId: number; productId: number }>>;
  };
  serial?: {
    getPorts: () => Promise<Array<{ getInfo: () => { usbVendorId?: number; usbProductId?: number } }>>;
    requestPort: () => Promise<{ getInfo: () => { usbVendorId?: number; usbProductId?: number } }>;
  };
  bluetooth?: {
    requestDevice: (opts: { acceptAllDevices: boolean; optionalServices?: string[] }) => Promise<{
      name?: string;
      id: string;
      gatt?: {
        connect: () => Promise<{
          getPrimaryService: (svc: string) => Promise<{
            getCharacteristic: (chr: string) => Promise<{
              readValue: () => Promise<DataView>;
            }>;
          }>;
        }>;
      };
    }>;
  };
  getBattery?: () => Promise<{ level: number; charging: boolean }>;
  connection?: {
    effectiveType?: string;
    downlink?: number;
    rtt?: number;
    type?: string;
  };
}

function PortIcon({ kind, className = 'h-4 w-4' }: { kind: PortKind; className?: string }) {
  switch (kind) {
    case 'USB-A':
    case 'USB-C / Thunderbolt':
      return <Usb className={className} />;
    case 'Bluetooth Radio':
      return <Bluetooth className={className} />;
    case 'Audio 3.5mm':
      return <Headphones className={className} />;
    case 'HDMI / DisplayPort':
      return <Monitor className={className} />;
    case 'Network / Ethernet':
      return <Wifi className={className} />;
    case 'Serial / COM':
      return <Cpu className={className} />;
    default:
      return <Plug className={className} />;
  }
}

function hexId(val?: number): string {
  return typeof val === 'number' ? `0x${val.toString(16).toUpperCase().padStart(4, '0')}` : 'N/A';
}

export function PortsView({
  ports,
  devices,
  bluetoothEnabled,
  settings,
  nativeSnapshot,
  onSelectDevice,
  onRefresh,
  onAddRealWebDevice,
}: {
  ports: LaptopPort[];
  devices: DeviceRecord[];
  bluetoothEnabled: boolean;
  settings: AppSettings;
  nativeSnapshot?: NativeSnapshotPayload | null;
  onSelectDevice: (id: string) => void;
  onRefresh: () => void;
  onAddRealWebDevice?: (name: string, id: string, batteryPct: number | null) => void;
}) {
  const [filter, setFilter] = useState<'all' | 'occupied' | 'available'>('all');
  const [probeItems, setProbeItems] = useState<LiveProbeItem[]>([]);
  const [probeNotice, setProbeNotice] = useState<string | null>(null);
  const [hostBattery, setHostBattery] = useState<{ level: number; charging: boolean } | null>(null);
  const [networkInfo, setNetworkInfo] = useState<string | null>(null);

  const nav = (typeof navigator !== 'undefined' ? navigator : {}) as unknown as NavigatorProbes;
  const hasUsb = typeof nav.usb?.requestDevice === 'function';
  const hasHid = typeof nav.hid?.requestDevice === 'function';
  const hasSerial = typeof nav.serial?.requestPort === 'function';
  const hasBt = typeof nav.bluetooth?.requestDevice === 'function';

  useEffect(() => {
    let active = true;
    const loadPassiveProbes = async () => {
      const found: LiveProbeItem[] = [];
      const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      if (typeof nav.getBattery === 'function') {
        try {
          const bat = await nav.getBattery();
          if (!active) return;
          setHostBattery({ level: Math.round(bat.level * 100), charging: bat.charging });
          found.push({
            id: 'probe-host-bat',
            source: 'Battery API',
            label: 'Laptop Internal Battery',
            detail: `${Math.round(bat.level * 100)}% · ${bat.charging ? 'Plugged in / Charging' : 'On Battery'}`,
            timestamp: nowStr,
          });
        } catch {
          // Ignore browser permission rejection
        }
      }

      if (nav.connection) {
        const parts = [
          nav.connection.type ? nav.connection.type.toUpperCase() : null,
          nav.connection.effectiveType ? `Speed tier: ${nav.connection.effectiveType.toUpperCase()}` : null,
          typeof nav.connection.downlink === 'number' ? `~${nav.connection.downlink} Mbps` : null,
        ].filter(Boolean);
        if (parts.length > 0 && active) {
          const detail = parts.join(' · ');
          setNetworkInfo(detail);
          found.push({
            id: 'probe-net',
            source: 'Network API',
            label: 'Active Network Link',
            detail,
            timestamp: nowStr,
          });
        }
      }

      if (typeof nav.usb?.getDevices === 'function') {
        try {
          const usbDevs = await nav.usb.getDevices();
          for (const d of usbDevs) {
            found.push({
              id: `usb-${d.vendorId}-${d.productId}`,
              source: 'WebUSB',
              label: d.productName || 'USB Device',
              detail: `${d.manufacturerName || 'Unknown vendor'} · VID ${hexId(d.vendorId)} / PID ${hexId(d.productId)}`,
              timestamp: nowStr,
            });
          }
        } catch {
          // Ignore denied permission
        }
      }

      if (typeof nav.hid?.getDevices === 'function') {
        try {
          const hidDevs = await nav.hid.getDevices();
          for (const d of hidDevs) {
            found.push({
              id: `hid-${d.vendorId}-${d.productId}`,
              source: 'WebHID',
              label: d.productName || 'HID Peripheral',
              detail: `VID ${hexId(d.vendorId)} / PID ${hexId(d.productId)}`,
              timestamp: nowStr,
            });
          }
        } catch {
          // Ignore denied permission
        }
      }

      if (typeof nav.serial?.getPorts === 'function') {
        try {
          const serialPorts = await nav.serial.getPorts();
          serialPorts.forEach((p, idx) => {
            const info = p.getInfo();
            found.push({
              id: `serial-${idx}-${info.usbVendorId ?? 'x'}`,
              source: 'Web Serial',
              label: `Serial / COM Port ${idx + 1}`,
              detail: `VID ${hexId(info.usbVendorId)} / PID ${hexId(info.usbProductId)}`,
              timestamp: nowStr,
            });
          });
        } catch {
          // Ignore denied permission
        }
      }

      if (active) setProbeItems(found);
    };

    loadPassiveProbes();
    return () => {
      active = false;
    };
  }, []);

  const addLiveItem = (item: LiveProbeItem) => {
    setProbeItems((prev) => {
      const rest = prev.filter((p) => p.id !== item.id);
      return [item, ...rest];
    });
  };

  const handleProbeUsb = async () => {
    if (!nav.usb) {
      setProbeNotice('WebUSB is not supported in this browser. Use Chromium (Chrome/Edge) or the Windows BlueSync desktop build for full USB port scanning.');
      return;
    }
    try {
      const d = await nav.usb.requestDevice({ filters: [] });
      addLiveItem({
        id: `usb-${d.vendorId}-${d.productId}`,
        source: 'WebUSB',
        label: d.productName || 'USB Device',
        detail: `${d.manufacturerName || 'USB Vendor'} · VID ${hexId(d.vendorId)} / PID ${hexId(d.productId)}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
      setProbeNotice(`Detected live USB device: ${d.productName || hexId(d.vendorId)}`);
    } catch (err) {
      setProbeNotice((err as Error).name === 'NotFoundError' ? 'USB selection cancelled.' : `WebUSB probe failed: ${(err as Error).message}`);
    }
  };

  const handleProbeHid = async () => {
    if (!nav.hid) {
      setProbeNotice('WebHID is not supported in this browser. Run BlueSync on Windows for native HID++ / controller / receiver enumeration.');
      return;
    }
    try {
      const list = await nav.hid.requestDevice({ filters: [] });
      if (list[0]) {
        const d = list[0];
        addLiveItem({
          id: `hid-${d.vendorId}-${d.productId}`,
          source: 'WebHID',
          label: d.productName || 'HID Peripheral',
          detail: `VID ${hexId(d.vendorId)} / PID ${hexId(d.productId)}`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        });
        setProbeNotice(`Detected live HID device: ${d.productName || hexId(d.vendorId)}`);
      }
    } catch (err) {
      setProbeNotice((err as Error).name === 'NotFoundError' ? 'HID selection cancelled.' : `WebHID probe failed: ${(err as Error).message}`);
    }
  };

  const handleProbeSerial = async () => {
    if (!nav.serial) {
      setProbeNotice('Web Serial is not supported in this browser. BlueSync on Windows reads Win32_SerialPort directly.');
      return;
    }
    try {
      const port = await nav.serial.requestPort();
      const info = port.getInfo();
      addLiveItem({
        id: `serial-${info.usbVendorId ?? 'x'}-${info.usbProductId ?? 'y'}`,
        source: 'Web Serial',
        label: 'Live Serial / COM Port',
        detail: `VID ${hexId(info.usbVendorId)} / PID ${hexId(info.usbProductId)}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
      setProbeNotice('Authorized a live Serial / COM port.');
    } catch (err) {
      setProbeNotice((err as Error).name === 'NotFoundError' ? 'Serial port selection cancelled.' : `Web Serial probe failed: ${(err as Error).message}`);
    }
  };

  const handleProbeBluetooth = async () => {
    if (!nav.bluetooth) {
      setProbeNotice('Web Bluetooth is not supported in this browser (e.g. iOS Safari or Firefox). Use Chrome/Edge on Android/Windows or install BlueSync-Setup.exe for native Windows Bluetooth battery readings.');
      return;
    }
    try {
      const d = await nav.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ['battery_service'],
      });
      let pct: number | null = null;
      try {
        if (d.gatt) {
          const server = await d.gatt.connect();
          const service = await server.getPrimaryService('battery_service');
          const char = await service.getCharacteristic('battery_level');
          const val = await char.readValue();
          const byte = val.getUint8(0);
          pct = byte >= 0 && byte <= 100 ? byte : null;
        }
      } catch {
        // Device does not expose standard GATT Battery Service (0x180F) to browsers.
      }
      addLiveItem({
        id: `bt-${d.id}`,
        source: 'Web Bluetooth',
        label: d.name || 'Bluetooth LE Device',
        detail:
          pct !== null
            ? `${pct}% (GATT 0x180F) · ID: ${d.id}`
            : `Battery blocked or Classic HFP only (browsers cannot read HFP AT+BIEV) · ID: ${d.id}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
      onAddRealWebDevice?.(d.name || 'Bluetooth LE Accessory', d.id, pct);
      setProbeNotice(
        pct !== null
          ? `Connected to ${d.name || d.id} — live battery: ${pct}%.`
          : `Connected to ${d.name || d.id}, but it does not expose standard BLE Battery Service (0x180F) to the browser. Classic headsets report battery via OS Hands-Free Profile instead.`
      );
    } catch (err) {
      setProbeNotice((err as Error).name === 'NotFoundError' ? 'Bluetooth selection cancelled.' : `Web Bluetooth probe failed: ${(err as Error).message}`);
    }
  };

  const connectedBluetoothDevices = devices.filter(
    (d) =>
      (d.connectionType === 'Bluetooth LE' || d.connectionType === 'Bluetooth Classic') &&
      d.connectionState === 'Connected'
  );

  const effectivePorts = ports.map((p) => {
    if (p.portKind === 'Bluetooth Radio') {
      return {
        ...p,
        status: bluetoothEnabled ? ('Active' as const) : ('Disabled' as const),
        connectedDeviceName: bluetoothEnabled
          ? `${connectedBluetoothDevices.length} active Bluetooth device${connectedBluetoothDevices.length === 1 ? '' : 's'}`
          : 'Bluetooth radio turned off',
      };
    }
    if (p.portKind === 'Network / Ethernet' && networkInfo) {
      return { ...p, dataRate: networkInfo };
    }
    return p;
  });

  const filteredPorts = effectivePorts.filter((p) => {
    if (filter === 'occupied') return p.status === 'Occupied' || p.status === 'Active';
    if (filter === 'available') return p.status === 'Available' || p.status === 'Disabled';
    return true;
  });

  const occupiedCount = effectivePorts.filter(
    (p) => p.status === 'Occupied' || p.status === 'Active'
  ).length;
  const availableCount = effectivePorts.filter((p) => p.status === 'Available').length;

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Ports & Connections"
        subtitle="Inspect physical laptop ports, USB receivers, audio/display outputs, network links, and connected Bluetooth hardware."
        actions={
          <button
            type="button"
            onClick={onRefresh}
            className="glass-inset inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-white/80 dark:text-slate-100 dark:hover:bg-white/15 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh connections
          </button>
        }
      />

      {/* Summary metrics */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="glass-panel rounded-2xl p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Active / Occupied Ports</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {occupiedCount}
            <span className="ml-1 text-sm font-normal text-slate-500 dark:text-slate-400">
              / {effectivePorts.length}
            </span>
          </div>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Available Ports</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {availableCount}
          </div>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Bluetooth Connected</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {bluetoothEnabled ? connectedBluetoothDevices.length : 0}
          </div>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Laptop Battery (Live API)</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {hostBattery ? `${hostBattery.level}%` : 'N/A'}
            </span>
            {hostBattery?.charging && (
              <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                <Zap className="h-3 w-3" aria-hidden="true" />
                Charging
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Transparency notice OR real native Windows hardware badge */}
      {nativeSnapshot ? (
        <section className="glass-panel rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Live Windows Hardware Detected ({nativeSnapshot.ports.length} items)
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Direct WMI / WinRT readings · Bluetooth radio: {nativeSnapshot.radioState}
                {nativeSnapshot.laptopBattery.percentage !== null &&
                  ` · Laptop battery: ${nativeSnapshot.laptopBattery.percentage}% (${nativeSnapshot.laptopBattery.status})`}
              </p>
            </div>
            <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
              Native Host Active
            </span>
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-200/70 dark:divide-white/10">
            {nativeSnapshot.ports.map((item) => (
              <div key={item.instanceId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 dark:text-slate-100">{item.name}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {item.portCategory}
                    {item.manufacturer ? ` · ${item.manufacturer}` : ''}
                    {item.vendorId && item.productId ? ` · ${item.vendorId}:${item.productId.replace('0x', '')}` : ''}
                  </div>
                </div>
                <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300 shrink-0">
                  {item.detail || item.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <div className="glass-panel flex items-start gap-3 rounded-2xl p-4 text-xs text-slate-700 dark:text-slate-300">
          <Info className="mt-0.5 h-4 w-4 shrink-0 accent-text" aria-hidden="true" />
          <p>
            Showing <strong className="font-semibold text-slate-900 dark:text-slate-100">only real hardware readings</strong> permitted by this browser (no simulated port entries). Use the live probe buttons below to authorize USB, HID, Serial, or Bluetooth hardware — or install{' '}
            <a href="/downloads/BlueSync-Setup.exe" download="BlueSync-Setup.exe" className="font-semibold accent-text hover:underline">
              BlueSync-Setup.exe
            </a>{' '}
            on Windows for automatic native WMI port monitoring.
          </p>
        </div>
      )}

      {/* Filter tabs + physical port grid */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Laptop physical &amp; wireless interfaces
          </h2>
          <div className="glass-inset inline-flex rounded-xl p-1">
            {(
              [
                ['all', 'All ports'],
                ['occupied', 'Occupied / Active'],
                ['available', 'Available'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-lg px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  filter === key
                    ? 'accent-bg text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {filteredPorts.length === 0 ? (
          <div className="glass-panel rounded-2xl p-5 text-xs text-slate-600 dark:text-slate-400">
            No live ports reported by this browser yet. Click <strong>Probe USB</strong>, <strong>Probe HID</strong>, <strong>Probe Serial</strong>, or <strong>Probe Bluetooth</strong> below (Chrome/Edge), or install <strong>BlueSync-Setup.exe</strong> on Windows to scan all physical USB/Audio/Display/COM/Bluetooth buses automatically.
          </div>
        ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filteredPorts.map((port) => {
            const linked = port.linkedDeviceId
              ? devices.find((d) => d.id === port.linkedDeviceId)
              : undefined;
            const statusTone =
              port.status === 'Active' || port.status === 'Occupied'
                ? 'text-emerald-700 dark:text-emerald-400'
                : port.status === 'Disabled'
                  ? 'text-red-700 dark:text-red-400'
                  : 'text-slate-500 dark:text-slate-400';

            return (
              <div
                key={port.id}
                className="glass-panel flex flex-col justify-between rounded-2xl p-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="glass-inset flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-700 dark:text-slate-200">
                        <PortIcon kind={port.portKind} className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {port.portLabel}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{port.busSpec}</p>
                      </div>
                    </div>
                    <span className={`text-xs font-semibold shrink-0 ${statusTone}`}>
                      {port.status}
                    </span>
                  </div>

                  <div className="glass-inset space-y-1.5 rounded-xl p-3 text-xs">
                    <div className="flex items-center gap-1.5 font-medium text-slate-900 dark:text-slate-100">
                      <Cable className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                      <span className="truncate">
                        {port.connectedDeviceName ?? 'Nothing plugged in'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                      {port.dataRate && <span className="tabular-nums">{port.dataRate}</span>}
                      {port.powerDelivery && <span>· {port.powerDelivery}</span>}
                      {port.deviceVendorId && (
                        <span className="font-mono">
                          · {port.deviceVendorId}:{port.deviceProductId?.replace('0x', '')}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {linked && (
                  <button
                    type="button"
                    onClick={() => onSelectDevice(linked.id)}
                    className="mt-3 text-left text-xs font-medium accent-text hover:underline"
                  >
                    Open linked device profile: {linked.customLabel || linked.name} →
                  </button>
                )}
              </div>
            );
          })}
        </div>
        )}
      </section>

      {/* Active Bluetooth connections list */}
      <section className="glass-panel rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Connected over Bluetooth ({bluetoothEnabled ? connectedBluetoothDevices.length : 0})
          </h2>
          {!bluetoothEnabled && (
            <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
              Radio disabled
            </span>
          )}
        </div>
        {!bluetoothEnabled ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Enable the Bluetooth radio from the Dashboard to view active Bluetooth links.
          </p>
        ) : connectedBluetoothDevices.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No Bluetooth devices are currently connected.
          </p>
        ) : (
          <div className="divide-y divide-slate-200/70 dark:divide-white/10">
            {connectedBluetoothDevices.map((d) => {
              const primary = d.components[0];
              const resolved = primary
                ? resolveComponentStatus(primary, true, {
                    criticalThreshold: settings.startup.criticalBatteryThreshold,
                    staleAfterMinutes: settings.startup.staleAfterMinutes,
                  })
                : null;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onSelectDevice(d.id)}
                  className="flex w-full items-center justify-between gap-3 py-2.5 text-left transition-colors hover:opacity-80"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <CategoryIcon category={d.category} className="h-4 w-4 shrink-0 text-slate-600 dark:text-slate-300" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {d.customLabel || d.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {d.connectionType} · {d.components.length} component{d.components.length === 1 ? '' : 's'}
                      </div>
                    </div>
                  </div>
                  {resolved && (
                    <BatteryToneText
                      percentage={resolved.percentage}
                      status={resolved.status}
                      critical={settings.startup.criticalBatteryThreshold}
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Live browser hardware probes */}
      <section className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Live browser hardware probes
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Request permission to read real hardware directly connected to this computer (requires user click; best in Chrome/Edge).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleProbeUsb}
              className="glass-inset rounded-xl px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-white/80 dark:text-slate-100 whitespace-nowrap shrink-0"
            >
              Probe USB {hasUsb ? '' : '(N/A)'}
            </button>
            <button
              type="button"
              onClick={handleProbeHid}
              className="glass-inset rounded-xl px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-white/80 dark:text-slate-100 whitespace-nowrap shrink-0"
            >
              Probe HID {hasHid ? '' : '(N/A)'}
            </button>
            <button
              type="button"
              onClick={handleProbeSerial}
              className="glass-inset rounded-xl px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-white/80 dark:text-slate-100 whitespace-nowrap shrink-0"
            >
              Probe Serial {hasSerial ? '' : '(N/A)'}
            </button>
            <button
              type="button"
              onClick={handleProbeBluetooth}
              className="rounded-xl accent-bg px-3 py-1.5 text-xs font-medium text-white whitespace-nowrap shrink-0"
            >
              Probe Bluetooth {hasBt ? '' : '(N/A)'}
            </button>
          </div>
        </div>

        {probeNotice && (
          <div className="glass-inset rounded-xl px-3.5 py-2.5 text-xs text-slate-800 dark:text-slate-200">
            {probeNotice}
          </div>
        )}

        {probeItems.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No live hardware devices granted yet. Click any probe button above to authorize a device connected to your laptop.
          </p>
        ) : (
          <div className="divide-y divide-slate-200/70 dark:divide-white/10">
            {probeItems.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {item.label}
                  </div>
                  <div className="text-slate-600 dark:text-slate-400">{item.detail}</div>
                </div>
                <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                  {item.source} · {item.timestamp}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
