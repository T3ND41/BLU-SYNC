import React, { useMemo, useState } from 'react';
import {
  BluetoothSearching,
  ExternalLink,
  Plus,
  RefreshCw,
  Search,
  Square,
} from 'lucide-react';
import type { DiscoveredCandidate } from '../engine/types';
import { describeRssiProximity } from '../engine/batteryEngine';
import { CategoryIcon, SectionHeader } from '../components/shared';

interface DiscoverViewProps {
  discovered: DiscoveredCandidate[];
  isScanning: boolean;
  onStartScan: () => void;
  onStopScan: () => void;
  onRefresh: () => void;
  onPairCandidate: (candidate: DiscoveredCandidate) => void;
  onAddRealWebDevice: (name: string, id: string, batteryPct: number | null) => void;
}

export function DiscoverView({
  discovered,
  isScanning,
  onStartScan,
  onStopScan,
  onRefresh,
  onPairCandidate,
  onAddRealWebDevice,
}: DiscoverViewProps) {
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'signal' | 'name'>('signal');
  const [webBtStatus, setWebBtStatus] = useState<string | null>(null);

  const webBtSupported =
    typeof navigator !== 'undefined' && 'bluetooth' in navigator;

  const handleWebBluetoothProbe = async () => {
    setWebBtStatus(null);
    if (!webBtSupported) {
      setWebBtStatus('Web Bluetooth API is unavailable in this browser. On Windows, BlueSync uses native Windows.Devices.Enumeration.');
      return;
    }
    try {
      const nav = navigator as unknown as {
        bluetooth: {
          requestDevice: (opts: { acceptAllDevices: boolean; optionalServices: string[] }) => Promise<{
            id: string;
            name?: string;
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
      };
      const device = await nav.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ['battery_service'],
      });
      let pct: number | null = null;
      try {
        if (device.gatt) {
          const server = await device.gatt.connect();
          const service = await server.getPrimaryService('battery_service');
          const char = await service.getCharacteristic('battery_level');
          const val = await char.readValue();
          const byte = val.getUint8(0);
          pct = byte >= 0 && byte <= 100 ? byte : null;
        }
      } catch {
        // Device does not expose standard battery_service over Web Bluetooth
      }
      onAddRealWebDevice(device.name || 'Bluetooth LE Accessory', device.id, pct);
      setWebBtStatus(
        `Added real Web Bluetooth device "${device.name || device.id}"${
          pct !== null ? ` (${pct}%)` : ' (battery service unsupported)'
        }.`
      );
    } catch (err) {
      setWebBtStatus(`Browser Bluetooth prompt closed or declined: ${(err as Error).message}`);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = discovered.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.manufacturer.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.connectionType.toLowerCase().includes(q)
    );
    return [...list].sort((a, b) =>
      sortBy === 'signal' ? b.rssiDbm - a.rssiDbm : a.name.localeCompare(b.name)
    );
  }, [discovered, query, sortBy]);

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Discover"
        subtitle="Scan simulated nearby hardware or probe a real Bluetooth LE device via the browser where supported."
        actions={
          <>
            {isScanning ? (
              <button
                type="button"
                onClick={onStopScan}
                className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700 hover:bg-red-100 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 whitespace-nowrap shrink-0"
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                Stop scan
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartScan}
                className="inline-flex items-center gap-2 rounded-lg accent-bg px-3.5 py-2 text-xs font-medium text-white accent-ring whitespace-nowrap shrink-0"
              >
                <BluetoothSearching className="h-3.5 w-3.5" aria-hidden="true" />
                Scan nearby
              </button>
            )}
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Refresh
            </button>
          </>
        }
      />

      {/* Web Bluetooth + Windows Settings fallback info */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 md:flex-row md:items-center md:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="min-w-0">
          <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
            Pairing &amp; hardware access transparency
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Where Windows restricts programmatic Classic pairing or disconnection, BlueSync links straight to{' '}
            <code className="font-mono text-[11px]">ms-settings:bluetooth</code>. You can also test a live browser BLE battery read.
          </p>
          {webBtStatus && (
            <p className="mt-2 text-xs font-medium accent-text">{webBtStatus}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleWebBluetoothProbe}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            Probe Web Bluetooth
          </button>
          <a
            href="ms-settings:bluetooth"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0"
          >
            Windows Bluetooth Settings
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search discovered candidates…"
            aria-label="Search discovered devices"
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 accent-ring dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
          <span>{isScanning ? 'Scanning actively…' : 'Scan idle'}</span>
          <select
            aria-label="Sort discovered devices"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'signal' | 'name')}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="signal">Strongest signal</option>
            <option value="name">Name (A–Z)</option>
          </select>
        </div>
      </div>

      {/* Discovered list */}
      <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No unpaired candidates available. Click Scan nearby to discover simulated accessories.
          </div>
        ) : (
          filtered.map((item) => {
            const prox = describeRssiProximity(item.rssiDbm);
            return (
              <div
                key={item.id}
                className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <CategoryIcon category={item.category} className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {item.name}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {item.manufacturer} · {item.connectionType} ·{' '}
                      <span className="font-mono tabular-nums">{item.rssiDbm} dBm</span> ({prox.label})
                    </div>
                    <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {item.batteryHint} · {item.services.join(', ')}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onPairCandidate(item)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg accent-bg px-3.5 py-2 text-xs font-medium text-white accent-ring whitespace-nowrap shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Pair &amp; add
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
