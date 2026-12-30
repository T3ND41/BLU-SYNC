import type {
  AudioEndpoint,
  DeviceRecord,
  LaptopPort,
} from './types';
import type { NativeSnapshotPayload } from './nativeBridge';

function hexId(val?: number): string {
  return typeof val === 'number'
    ? `0x${val.toString(16).toUpperCase().padStart(4, '0')}`
    : 'N/A';
}

interface BrowserProbeNavigator {
  getBattery?: () => Promise<{ level: number; charging: boolean }>;
  getGamepads?: () => Array<Gamepad | null>;
  mediaDevices?: {
    enumerateDevices?: () => Promise<MediaDeviceInfo[]>;
  };
  usb?: {
    getDevices?: () => Promise<Array<{ productName?: string; manufacturerName?: string; vendorId: number; productId: number }>>;
    requestDevice?: (opts: { filters: Array<Record<string, unknown>> }) => Promise<{ productName?: string; manufacturerName?: string; vendorId: number; productId: number }>;
  };
  hid?: {
    getDevices?: () => Promise<Array<{ productName?: string; vendorId: number; productId: number }>>;
    requestDevice?: (opts: { filters: Array<Record<string, unknown>> }) => Promise<Array<{ productName?: string; vendorId: number; productId: number }>>;
  };
  serial?: {
    getPorts?: () => Promise<Array<{ getInfo: () => { usbVendorId?: number; usbProductId?: number } }>>;
    requestPort?: () => Promise<{ getInfo: () => { usbVendorId?: number; usbProductId?: number } }>;
  };
  bluetooth?: {
    requestDevice?: (opts: { acceptAllDevices: boolean; optionalServices?: string[] }) => Promise<{ name?: string; id: string }>;
  };
  connection?: {
    type?: string;
    effectiveType?: string;
    downlink?: number;
  };
}

export interface BrowserHardwareScan {
  devices: DeviceRecord[];
  ports: LaptopPort[];
  audioEndpoints: AudioEndpoint[];
  hostBattery: { percentage: number; charging: boolean } | null;
  networkSummary: string | null;
}

/**
 * Converts real Windows WMI / WinRT snapshots (received inside BlueSync.exe)
 * into BlueSync DeviceRecord entries with strictly nullable battery levels.
 */
export function mapNativeSnapshotToDevices(
  snapshot: NativeSnapshotPayload
): DeviceRecord[] {
  const nowIso = snapshot.timestamp || new Date().toISOString();
  const out: DeviceRecord[] = [];

  for (const bt of snapshot.bluetoothDevices) {
    const hasPct = typeof bt.batteryPercentage === 'number' && Number.isFinite(bt.batteryPercentage);
    out.push({
      id: `win-bt-${bt.id}`,
      name: bt.name || 'Bluetooth Device',
      manufacturer: 'Windows Bluetooth',
      model: bt.connectionType,
      category: /pod|bud|airpod/i.test(bt.name)
        ? 'Earbuds'
        : /head|wh-|xm|bose|qc/i.test(bt.name)
          ? 'Headphones'
          : /controller|xbox|dualsense|gamepad/i.test(bt.name)
            ? 'Controller'
            : /mouse|mx master|viper/i.test(bt.name)
              ? 'Mouse'
              : /keyboard|keychron/i.test(bt.name)
                ? 'Keyboard'
                : /speaker|jbl|sonos/i.test(bt.name)
                  ? 'Speaker'
                  : 'Accessory',
      connectionType:
        bt.connectionType === 'Bluetooth Classic' ? 'Bluetooth Classic' : 'Bluetooth LE',
      connectionState: bt.isConnected ? 'Connected' : 'Disconnected',
      bluetoothId: bt.id,
      deviceClass: bt.connectionType,
      rssiDbm: null,
      isPaired: true,
      isFavourite: false,
      isSimulated: false,
      services: hasPct
        ? [bt.connectionType === 'Bluetooth Classic' ? 'Windows HFP / PnP Battery' : '0x180F Battery']
        : ['Windows Paired Device'],
      lastDetectedAt: nowIso,
      lastConnectedAt: bt.isConnected ? nowIso : null,
      integrationProvider: 'Windows WinRT Bluetooth Provider',
      supportStatus: hasPct ? 'Partially Supported' : 'Basic Detection',
      groupIds: [],
      components: [
        {
          componentId: `cmp-win-bt-${bt.id}`,
          parentDeviceId: `win-bt-${bt.id}`,
          componentName: 'Main Battery',
          componentType: 'Shared Device',
          batteryPercentage: hasPct ? bt.batteryPercentage : null,
          batteryStatus: hasPct
            ? 'Available'
            : bt.isConnected
              ? 'Unsupported'
              : 'Unavailable',
          chargingStatus: 'Unknown',
          connectionStatus: bt.isConnected ? 'Connected' : 'Disconnected',
          lastUpdated: hasPct ? nowIso : null,
          batterySource: hasPct
            ? bt.connectionType === 'Bluetooth Classic'
              ? 'Windows Battery Reporting'
              : 'Standard Bluetooth Battery Service (0x180F)'
            : 'Unavailable',
          isAvailable: hasPct,
          isStale: false,
          manufacturer: 'Windows Bluetooth',
          model: bt.name,
          componentIdentifier: bt.id,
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
        unsupportedReason: hasPct
          ? undefined
          : 'Device does not report battery via Windows (GATT 0x180F or HFP PnP property).',
      },
    });
  }

  return out;
}

export function mapNativeSnapshotToPorts(
  snapshot: NativeSnapshotPayload
): LaptopPort[] {
  return snapshot.ports.map((p) => {
    const portKind =
      p.portCategory === 'Bluetooth Radio'
        ? ('Bluetooth Radio' as const)
        : p.portCategory === 'Audio'
          ? ('Audio 3.5mm' as const)
          : p.portCategory === 'Display / HDMI'
            ? ('HDMI / DisplayPort' as const)
            : p.portCategory === 'Serial / COM'
              ? ('Serial / COM' as const)
              : p.portCategory === 'Network / Ethernet'
                ? ('Network / Ethernet' as const)
                : ('USB-A' as const);

    return {
      id: `win-port-${p.instanceId}`,
      portLabel: p.name,
      portKind,
      busSpec: p.portCategory,
      status:
        p.status === 'Connected' || p.status === 'OK'
          ? ('Active' as const)
          : p.status === 'Available' || p.status === 'Idle'
            ? ('Available' as const)
            : ('Occupied' as const),
      connectedDeviceName: p.manufacturer ? `${p.name} (${p.manufacturer})` : p.name,
      deviceVendorId: p.vendorId ?? undefined,
      deviceProductId: p.productId ?? undefined,
      dataRate: p.detail ?? undefined,
      isSimulated: false,
    };
  });
}

/**
 * Passively reads ONLY real hardware exposed by the current browser
 * without inventing any fake device names or battery percentages.
 */
export async function scanRealBrowserHardware(): Promise<BrowserHardwareScan> {
  const nav = (typeof navigator !== 'undefined' ? navigator : {}) as unknown as BrowserProbeNavigator;
  const nowIso = new Date().toISOString();
  const devices: DeviceRecord[] = [];
  const ports: LaptopPort[] = [];
  const audioEndpoints: AudioEndpoint[] = [];
  let hostBattery: { percentage: number; charging: boolean } | null = null;
  let networkSummary: string | null = null;

  // 1. Real laptop battery via Battery Status API
  if (typeof nav.getBattery === 'function') {
    try {
      const bat = await nav.getBattery();
      const pct = Math.max(0, Math.min(100, Math.round(bat.level * 100)));
      hostBattery = { percentage: pct, charging: Boolean(bat.charging) };
      ports.push({
        id: 'real-host-battery',
        portLabel: 'Laptop Internal Battery',
        portKind: 'USB-C / Thunderbolt',
        busSpec: 'Browser Battery Status API',
        status: 'Active',
        connectedDeviceName: `${pct}% · ${bat.charging ? 'Charging / Plugged in' : 'Discharging'}`,
        powerDelivery: bat.charging ? 'External power connected' : 'On battery power',
        isSimulated: false,
      });
    } catch {
      // Unsupported or blocked
    }
  }

  // 2. Real network link info
  if (nav.connection) {
    const parts = [
      nav.connection.type ? nav.connection.type.toUpperCase() : null,
      nav.connection.effectiveType ? nav.connection.effectiveType.toUpperCase() : null,
      typeof nav.connection.downlink === 'number' ? `~${nav.connection.downlink} Mbps` : null,
    ].filter(Boolean);
    if (parts.length > 0) {
      networkSummary = parts.join(' · ');
      ports.push({
        id: 'real-network-link',
        portLabel: 'Active Network Interface',
        portKind: 'Network / Ethernet',
        busSpec: 'Browser Network Information API',
        status: 'Active',
        connectedDeviceName: 'Connected network link',
        dataRate: networkSummary,
        isSimulated: false,
      });
    }
  }

  // 3. Real connected gamepads
  if (typeof nav.getGamepads === 'function') {
    try {
      const pads = nav.getGamepads() ?? [];
      for (const pad of pads) {
        if (!pad) continue;
        const id = `real-pad-${pad.index}`;
        devices.push({
          id,
          name: pad.id || `Gamepad ${pad.index + 1}`,
          manufacturer: 'Browser Gamepad API',
          model: pad.mapping || 'Standard Input',
          category: 'Controller',
          connectionType: 'HID Wireless',
          connectionState: pad.connected ? 'Connected' : 'Disconnected',
          bluetoothId: `GAMEPAD-${pad.index}`,
          deviceClass: 'HID / Gamepad',
          rssiDbm: null,
          isPaired: true,
          isFavourite: false,
          isSimulated: false,
          services: ['Gamepad Input API'],
          lastDetectedAt: nowIso,
          lastConnectedAt: pad.connected ? nowIso : null,
          integrationProvider: 'Browser Gamepad API',
          supportStatus: 'Basic Detection',
          groupIds: [],
          playerSlot: pad.index + 1,
          components: [
            {
              componentId: `cmp-${id}`,
              parentDeviceId: id,
              componentName: 'Controller Battery',
              componentType: 'Controller',
              batteryPercentage: null,
              batteryStatus: 'Unsupported',
              chargingStatus: 'Unknown',
              connectionStatus: pad.connected ? 'Connected' : 'Disconnected',
              lastUpdated: null,
              batterySource: 'Unavailable',
              isAvailable: false,
              isStale: false,
              manufacturer: 'Gamepad API',
              model: pad.id,
              componentIdentifier: `PAD-${pad.index}`,
              lowBatteryThreshold: 15,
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
            unsupportedReason: 'Web Gamepad API does not report battery percentage.',
          },
        });
      }
    } catch {
      // Ignore
    }
  }

  // 4. Real audio input/output devices (names appear once user grants mic permission)
  if (typeof nav.mediaDevices?.enumerateDevices === 'function') {
    try {
      const list = await nav.mediaDevices.enumerateDevices();
      let outIdx = 0;
      let inIdx = 0;
      for (const dev of list) {
        if (dev.kind !== 'audiooutput' && dev.kind !== 'audioinput') continue;
        const isOutput = dev.kind === 'audiooutput';
        if (isOutput) outIdx += 1;
        else inIdx += 1;
        const fallback = isOutput ? `Audio Output ${outIdx}` : `Audio Input ${inIdx}`;
        audioEndpoints.push({
          id: `real-aud-${dev.kind}-${dev.deviceId || (isOutput ? outIdx : inIdx)}`,
          name: dev.label || fallback,
          direction: isOutput ? 'Playback' : 'Recording',
          isDefault: dev.deviceId === 'default',
          volume: 100,
          muted: false,
          connectionState: 'Connected',
          sampleRate: 'Browser MediaDevices API',
          capabilities: [isOutput ? 'Playback' : 'Recording'],
        });
      }
    } catch {
      // Ignore
    }
  }

  // 5. Previously authorized WebUSB devices
  if (typeof nav.usb?.getDevices === 'function') {
    try {
      const usbList = await nav.usb.getDevices();
      for (const d of usbList) {
        ports.push({
          id: `real-usb-${d.vendorId}-${d.productId}`,
          portLabel: d.productName || 'Authorized USB Device',
          portKind: 'USB-A',
          busSpec: 'WebUSB API (Live)',
          status: 'Active',
          connectedDeviceName: d.manufacturerName || d.productName || 'USB Hardware',
          deviceVendorId: hexId(d.vendorId),
          deviceProductId: hexId(d.productId),
          isSimulated: false,
        });
      }
    } catch {
      // Ignore
    }
  }

  // 6. Previously authorized WebHID devices
  if (typeof nav.hid?.getDevices === 'function') {
    try {
      const hidList = await nav.hid.getDevices();
      for (const d of hidList) {
        ports.push({
          id: `real-hid-${d.vendorId}-${d.productId}`,
          portLabel: d.productName || 'Authorized HID Peripheral',
          portKind: 'USB-A',
          busSpec: 'WebHID API (Live)',
          status: 'Active',
          connectedDeviceName: d.productName || 'HID Hardware',
          deviceVendorId: hexId(d.vendorId),
          deviceProductId: hexId(d.productId),
          isSimulated: false,
        });
      }
    } catch {
      // Ignore
    }
  }

  // 7. Previously authorized Web Serial ports
  if (typeof nav.serial?.getPorts === 'function') {
    try {
      const serialPorts = await nav.serial.getPorts();
      serialPorts.forEach((p, idx) => {
        const info = p.getInfo();
        ports.push({
          id: `real-serial-${idx}-${info.usbVendorId ?? 'x'}`,
          portLabel: `Serial / COM Port ${idx + 1}`,
          portKind: 'Serial / COM',
          busSpec: 'Web Serial API (Live)',
          status: 'Active',
          connectedDeviceName: `VID ${hexId(info.usbVendorId)} / PID ${hexId(info.usbProductId)}`,
          deviceVendorId: hexId(info.usbVendorId),
          deviceProductId: hexId(info.usbProductId),
          isSimulated: false,
        });
      });
    } catch {
      // Ignore
    }
  }

  return { devices, ports, audioEndpoints, hostBattery, networkSummary };
}
