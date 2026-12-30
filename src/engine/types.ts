export type NavSection =
  | 'dashboard'
  | 'devices'
  | 'discover'
  | 'battery'
  | 'wireless'
  | 'ports'
  | 'audio'
  | 'controllers'
  | 'finder'
  | 'history'
  | 'compatibility'
  | 'automations'
  | 'notifications'
  | 'settings'
  | 'release';

export type DeviceCategory =
  | 'Earbuds'
  | 'Headphones'
  | 'Speaker'
  | 'Keyboard'
  | 'Mouse'
  | 'Controller'
  | 'Smartwatch'
  | 'Tracker'
  | 'Sensor'
  | 'Accessory';

export type ConnectionType =
  | 'Bluetooth LE'
  | 'Bluetooth Classic'
  | 'USB 2.4 GHz Receiver'
  | 'HID Wireless'
  | 'Xbox Wireless Adapter'
  | 'Manufacturer Dongle';

export type ConnectionState = 'Connected' | 'Disconnected' | 'Pairing' | 'Unavailable';

export type BatteryStatus =
  | 'Available'
  | 'Unavailable'
  | 'Unsupported'
  | 'Unknown'
  | 'Stale'
  | 'Charging'
  | 'Discharging'
  | 'Fully Charged';

export type ChargingStatus = 'Charging' | 'Discharging' | 'Full' | 'Not Charging' | 'Unknown';

export type ComponentType =
  | 'Left Earbud'
  | 'Right Earbud'
  | 'Charging Case'
  | 'Left Earcup'
  | 'Right Earcup'
  | 'Main Headset'
  | 'Microphone'
  | 'Transmitter'
  | 'Dock'
  | 'Controller'
  | 'Keyboard'
  | 'Mouse'
  | 'Trackpad'
  | 'Number Pad'
  | 'Speaker Unit'
  | 'Subwoofer'
  | 'Battery Pack'
  | 'Watch'
  | 'Sensor'
  | 'Shared Device';

export type BatterySource =
  | 'Windows Battery Reporting'
  | 'Standard Bluetooth Battery Service (0x180F)'
  | 'Bluetooth GATT Characteristic'
  | 'Device Compatibility Profile'
  | 'USB HID Vendor Protocol'
  | 'Controller Input API'
  | 'Unavailable';

export type SupportStatus =
  | 'Fully Supported'
  | 'Partially Supported'
  | 'Basic Detection'
  | 'Experimental'
  | 'Unsupported'
  | 'Not Tested';

export type ThemeMode = 'light' | 'dark' | 'system';
export type AccentColor = 'cobalt' | 'teal' | 'indigo' | 'amber';

export interface DeviceComponent {
  componentId: string;
  parentDeviceId: string;
  componentName: string;
  componentType: ComponentType;
  /** Strictly nullable. Missing data must never be represented as 0%. */
  batteryPercentage: number | null;
  batteryStatus: BatteryStatus;
  chargingStatus: ChargingStatus;
  connectionStatus: ConnectionState;
  lastUpdated: string | null;
  batterySource: BatterySource;
  isAvailable: boolean;
  isStale: boolean;
  manufacturer: string;
  model: string;
  componentIdentifier: string;
  lowBatteryThreshold: number;
  notificationsEnabled: boolean;
}

export interface DeviceCapabilities {
  anc: boolean;
  transparency: boolean;
  ambientMode: boolean;
  equalizer: boolean;
  spatialAudio: boolean;
  wearDetection: boolean;
  touchControls: boolean;
  soundAlert: boolean;
  firmwareVersion?: string;
  manufacturerAppUrl?: string;
  unsupportedReason?: string;
  activeAncMode?: 'Off' | 'ANC' | 'Transparency' | 'Ambient';
  activeEqPreset?: 'Flat' | 'Vocal' | 'Bass Boost' | 'Studio';
}

export interface DeviceRecord {
  id: string;
  name: string;
  customLabel?: string;
  manufacturer: string;
  model: string;
  category: DeviceCategory;
  connectionType: ConnectionType;
  connectionState: ConnectionState;
  bluetoothId: string;
  deviceClass: string;
  rssiDbm: number | null;
  isPaired: boolean;
  isFavourite: boolean;
  isSimulated: boolean;
  services: string[];
  lastDetectedAt: string;
  lastConnectedAt: string | null;
  integrationProvider: string;
  supportStatus: SupportStatus;
  groupIds: string[];
  playerSlot?: number;
  components: DeviceComponent[];
  capabilities: DeviceCapabilities;
  notes?: string;
}

export interface DeviceGroup {
  id: string;
  name: string;
  description: string;
  isSmart: boolean;
  ruleCategory?: DeviceCategory;
}

export interface BatteryReadingPoint {
  id: string;
  deviceId: string;
  componentId: string;
  componentName: string;
  percentage: number | null;
  chargingStatus: ChargingStatus;
  timestamp: string;
}

export interface ConnectionEvent {
  id: string;
  deviceId: string;
  deviceName: string;
  eventType:
    | 'Connected'
    | 'Disconnected'
    | 'Paired'
    | 'Charging Started'
    | 'Low Battery'
    | 'Discovered'
    | 'Error'
    | 'Stale Reading';
  detail: string;
  timestamp: string;
}

export type NotificationKind =
  | 'Low Battery'
  | 'Critical Battery'
  | 'Connected'
  | 'Disconnected'
  | 'Pairing'
  | 'Charging'
  | 'Unsupported Device'
  | 'Stale Battery'
  | 'Device Error';

export interface NotificationItem {
  id: string;
  kind: NotificationKind;
  title: string;
  message: string;
  deviceId?: string;
  componentId?: string;
  timestamp: string;
  read: boolean;
}

export type AutomationTrigger =
  | 'battery_below'
  | 'device_disconnected'
  | 'device_connected'
  | 'battery_critical'
  | 'stale_reading'
  | 'quiet_hours';

export interface AutomationRule {
  id: string;
  name: string;
  enabled: boolean;
  trigger: AutomationTrigger;
  thresholdPercentage?: number;
  targetDeviceId?: string;
  actionDescription: string;
  createdAt: string;
}

export interface AutomationHistoryEntry {
  id: string;
  ruleId: string;
  ruleName: string;
  outcome: string;
  timestamp: string;
}

export interface CompatibilityProfile {
  id: string;
  manufacturer: string;
  productFamily: string;
  model: string;
  hardwareRevision: string;
  connectionType: ConnectionType;
  detectionMethod: string;
  batterySupport: boolean;
  componentBatterySupport: boolean;
  chargingCaseSupport: boolean;
  advancedControls: string[];
  integrationProvider: string;
  firmwareRequirements: string;
  testingStatus: SupportStatus;
  knownLimitations: string;
  source: 'Built-in' | 'Community Imported';
  identityMatchers: {
    vendorId?: string;
    productId?: string;
    serviceUuids: string[];
  };
}

export interface AudioEndpoint {
  id: string;
  name: string;
  linkedDeviceId?: string;
  direction: 'Playback' | 'Recording';
  isDefault: boolean;
  volume: number;
  muted: boolean;
  connectionState: ConnectionState;
  sampleRate: string;
  capabilities: string[];
}

export interface StartupSettings {
  startWithWindows: boolean;
  startMinimized: boolean;
  enableBackgroundMonitoring: boolean;
  minimizeToTray: boolean;
  closeToTray: boolean;
  enableBackgroundNotifications: boolean;
  pollingIntervalSeconds: number;
  pauseMonitoringOnBatterySaver: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  criticalBatteryThreshold: number;
  staleAfterMinutes: number;
}

export interface AppSettings {
  theme: ThemeMode;
  accent: AccentColor;
  showSimulatedNotice: boolean;
  startup: StartupSettings;
  privacyLocalOnly: boolean;
  retentionDays: number;
}

export interface DiagnosticsIssue {
  id: string;
  severity: 'Info' | 'Warning' | 'Error';
  deviceId: string;
  deviceName: string;
  category:
    | 'Repeated Disconnections'
    | 'Stale Battery Data'
    | 'Unsupported Services'
    | 'Discovery Issue'
    | 'Integration Failure';
  summary: string;
  recommendation: string;
}

export interface DiscoveredCandidate {
  id: string;
  name: string;
  manufacturer: string;
  category: DeviceCategory;
  connectionType: ConnectionType;
  bluetoothId: string;
  rssiDbm: number;
  isPaired: boolean;
  services: string[];
  batteryHint: string;
  isSimulated: boolean;
}

export type PortKind =
  | 'USB-A'
  | 'USB-C / Thunderbolt'
  | 'Bluetooth Radio'
  | 'Audio 3.5mm'
  | 'HDMI / DisplayPort'
  | 'Serial / COM'
  | 'Network / Ethernet';

export interface LaptopPort {
  id: string;
  portLabel: string;
  portKind: PortKind;
  busSpec: string;
  status: 'Occupied' | 'Active' | 'Available' | 'Disabled';
  connectedDeviceName: string | null;
  deviceVendorId?: string;
  deviceProductId?: string;
  powerDelivery?: string;
  dataRate?: string;
  linkedDeviceId?: string;
  isSimulated: boolean;
}
