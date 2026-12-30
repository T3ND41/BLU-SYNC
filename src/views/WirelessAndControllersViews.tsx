import React, { useEffect, useState } from 'react';
import { Gamepad2, RadioReceiver, Usb, Vibrate } from 'lucide-react';
import type { AppSettings, DeviceRecord } from '../engine/types';
import {
  ComponentBatteryRow,
  SectionHeader,
  formatRelativeTime,
  supportToneClass,
} from '../components/shared';

export function WirelessDevicesView({
  devices,
  settings,
  onSelectDevice,
}: {
  devices: DeviceRecord[];
  settings: AppSettings;
  onSelectDevice: (id: string) => void;
}) {
  const nonBluetooth = devices.filter(
    (d) =>
      d.connectionType !== 'Bluetooth LE' && d.connectionType !== 'Bluetooth Classic'
  );

  const providers = [
    {
      name: 'Logitech HID++ 2.0 Provider',
      transport: 'USB 2.4 GHz Receiver (Bolt / Unifying)',
      status: 'Fully Supported',
      note: 'Exposes independent battery records per paired mouse/keyboard on the same receiver.',
    },
    {
      name: 'Xbox Wireless Adapter Provider',
      transport: 'Xbox Wireless Protocol / Windows.Gaming.Input',
      status: 'Fully Supported',
      note: 'Tracks player slots and pack levels independently for every connected controller.',
    },
    {
      name: 'Razer / Corsair / SteelSeries Research',
      transport: 'Vendor USB HID Feature Reports',
      status: 'Experimental',
      note: 'Read-only prototype profiles; vendor software may claim exclusive HID handles.',
    },
    {
      name: 'Multi-Unit Speaker Dongle Provider',
      transport: 'Manufacturer Wireless Transmitter',
      status: 'Experimental',
      note: 'Maps satellites, subwoofer, and transmitter dock into dynamic child components.',
    },
  ];

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Wireless Devices & Receivers"
        subtitle="Dedicated non-Bluetooth providers for USB 2.4 GHz dongles, HID++ receivers, and controller adapters. USB receivers do not use ordinary Bluetooth APIs."
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {nonBluetooth.map((device) => (
          <div
            key={device.id}
            className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  {device.connectionType === 'USB 2.4 GHz Receiver' ? (
                    <Usb className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <RadioReceiver className="h-5 w-5" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectDevice(device.id)}
                    className="truncate text-sm font-semibold text-slate-900 hover:underline dark:text-slate-100"
                  >
                    {device.customLabel || device.name}
                  </button>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {device.connectionType} · {device.integrationProvider}
                  </div>
                </div>
              </div>
              <span className={`text-xs font-medium shrink-0 ${supportToneClass(device.supportStatus)}`}>
                {device.supportStatus}
              </span>
            </div>

            <div className="mt-3 divide-y divide-slate-100 border-t border-slate-100 pt-2 dark:divide-slate-800 dark:border-slate-800">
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
          </div>
        ))}
      </div>

      <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Wireless Device Provider Architecture
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3 font-medium">Provider</th>
                <th className="px-5 py-3 font-medium">Transport</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {providers.map((p) => (
                <tr key={p.name}>
                  <td className="px-5 py-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">{p.name}</td>
                  <td className="px-5 py-3 text-slate-600 dark:text-slate-400">{p.transport}</td>
                  <td className={`px-5 py-3 font-medium whitespace-nowrap ${supportToneClass(p.status as DeviceRecord['supportStatus'])}`}>{p.status}</td>
                  <td className="px-5 py-3 text-slate-600 dark:text-slate-400">{p.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export function ControllersView({
  devices,
  settings,
  onSelectDevice,
}: {
  devices: DeviceRecord[];
  settings: AppSettings;
  onSelectDevice: (id: string) => void;
}) {
  const controllers = devices.filter((d) => d.category === 'Controller');
  const [selectedId, setSelectedId] = useState(controllers[0]?.id ?? '');
  const [testLog, setTestLog] = useState<string>('Ready — press a test control or plug in a browser-supported gamepad.');
  const [stickPos, setStickPos] = useState({ lx: 0, ly: 0, lt: 0, rt: 0 });
  const [pressedBtn, setPressedBtn] = useState<string | null>(null);
  const [liveGamepadCount, setLiveGamepadCount] = useState(0);

  useEffect(() => {
    const syncPads = () => {
      const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
      setLiveGamepadCount(pads.length);
    };
    syncPads();
    window.addEventListener('gamepadconnected', syncPads);
    window.addEventListener('gamepaddisconnected', syncPads);
    return () => {
      window.removeEventListener('gamepadconnected', syncPads);
      window.removeEventListener('gamepaddisconnected', syncPads);
    };
  }, []);

  const activeController = controllers.find((c) => c.id === selectedId) ?? controllers[0];

  const triggerRumble = () => {
    const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
    const first = pads[0] as unknown as {
      vibrationActuator?: {
        playEffect: (type: string, params: { duration: number; strongMagnitude: number; weakMagnitude: number }) => Promise<string>;
      };
    } | undefined;

    if (first?.vibrationActuator) {
      first.vibrationActuator
        .playEffect('dual-rumble', { duration: 250, strongMagnitude: 0.7, weakMagnitude: 0.4 })
        .then(() => setTestLog(`Sent hardware rumble pulse to connected gamepad.`))
        .catch(() => setTestLog(`Vibration rejected by connected browser gamepad.`));
    } else {
      setTestLog(`Simulated vibration test for ${activeController?.name ?? 'Controller'} (no physical Web Gamepad detected).`);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Game Controllers"
        subtitle={`Every controller keeps an independent battery record and player slot — readings are never merged. Browser Gamepad API detected: ${liveGamepadCount}.`}
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {controllers.map((ctrl) => {
          const isSelected = ctrl.id === activeController?.id;
          return (
            <div
              key={ctrl.id}
              className={`rounded-2xl border p-4 text-left transition-colors ${
                isSelected
                  ? 'glass-panel-strong accent-border'
                  : 'glass-panel'
              }`}
            >
              <button
                type="button"
                onClick={() => setSelectedId(ctrl.id)}
                className="w-full text-left accent-ring rounded-lg"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="glass-inset flex h-9 w-9 items-center justify-center rounded-xl text-slate-700 dark:text-slate-200">
                      <Gamepad2 className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {ctrl.customLabel || ctrl.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Player {ctrl.playerSlot ?? '—'} · {ctrl.connectionType}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="mt-3 border-t border-slate-900/10 pt-2 dark:border-white/10">
                  {ctrl.components.map((comp) => (
                    <ComponentBatteryRow
                      key={comp.componentId}
                      component={comp}
                      parentConnected={ctrl.connectionState === 'Connected'}
                      criticalThreshold={settings.startup.criticalBatteryThreshold}
                      staleAfterMinutes={settings.startup.staleAfterMinutes}
                    />
                  ))}
                </div>
              </button>
              <div className="mt-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Last connected {formatRelativeTime(ctrl.lastConnectedAt)}</span>
                <button
                  type="button"
                  onClick={() => onSelectDevice(ctrl.id)}
                  className="accent-text font-medium hover:underline accent-ring rounded"
                >
                  Profile
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Interactive controller test bench */}
      {activeController && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Input &amp; vibration test — {activeController.name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{testLog}</p>
            </div>
            <button
              type="button"
              onClick={triggerRumble}
              className="inline-flex items-center gap-2 rounded-lg accent-bg px-3.5 py-2 text-xs font-medium text-white accent-ring whitespace-nowrap shrink-0"
            >
              <Vibrate className="h-3.5 w-3.5" aria-hidden="true" />
              Test vibration
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-3">
            {/* Stick diagnostic */}
            <div className="space-y-3">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Left stick sweep
              </div>
              <div className="flex items-center gap-4">
                <div className="relative h-24 w-24 shrink-0 rounded-full border border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-950">
                  <div className="absolute left-1/2 top-0 h-full w-px bg-slate-200 dark:bg-slate-800" />
                  <div className="absolute left-0 top-1/2 h-px w-full bg-slate-200 dark:bg-slate-800" />
                  <div
                    className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full accent-bg transition-transform duration-100"
                    style={{
                      left: `${50 + stickPos.lx * 38}%`,
                      top: `${50 + stickPos.ly * 38}%`,
                    }}
                  />
                </div>
                <div className="space-y-2 text-xs">
                  <label className="block text-slate-600 dark:text-slate-400">
                    X axis ({stickPos.lx.toFixed(2)})
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.05}
                      value={stickPos.lx}
                      onChange={(e) => setStickPos((p) => ({ ...p, lx: Number(e.target.value) }))}
                      className="mt-1 block w-32 accent-blue-600"
                    />
                  </label>
                  <label className="block text-slate-600 dark:text-slate-400">
                    Y axis ({stickPos.ly.toFixed(2)})
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.05}
                      value={stickPos.ly}
                      onChange={(e) => setStickPos((p) => ({ ...p, ly: Number(e.target.value) }))}
                      className="mt-1 block w-32 accent-blue-600"
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Face buttons */}
            <div className="space-y-3">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Button test monitor
              </div>
              <div className="grid grid-cols-4 gap-2">
                {['A', 'B', 'X', 'Y', 'LB', 'RB', 'View', 'Menu'].map((btn) => (
                  <button
                    key={btn}
                    type="button"
                    onClick={() => {
                      setPressedBtn(btn);
                      setTestLog(`Input check registered button "${btn}" on ${activeController.name}.`);
                    }}
                    className={`rounded-lg border px-2 py-2.5 font-mono text-xs font-semibold transition-colors ${
                      pressedBtn === btn
                        ? 'accent-border accent-soft accent-text'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200'
                    }`}
                  >
                    {btn}
                  </button>
                ))}
              </div>
            </div>

            {/* Triggers */}
            <div className="space-y-3">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Trigger pressure (0–100%)
              </div>
              <label className="block text-xs text-slate-600 dark:text-slate-400">
                Left trigger (LT) · <span className="font-mono tabular-nums">{stickPos.lt}%</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={stickPos.lt}
                  onChange={(e) => setStickPos((p) => ({ ...p, lt: Number(e.target.value) }))}
                  className="mt-1.5 block w-full accent-blue-600"
                />
              </label>
              <label className="block text-xs text-slate-600 dark:text-slate-400">
                Right trigger (RT) · <span className="font-mono tabular-nums">{stickPos.rt}%</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={stickPos.rt}
                  onChange={(e) => setStickPos((p) => ({ ...p, rt: Number(e.target.value) }))}
                  className="mt-1.5 block w-full accent-blue-600"
                />
              </label>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
