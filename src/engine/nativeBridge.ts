export interface NativePortEntry {
  instanceId: string;
  portCategory: string;
  name: string;
  manufacturer?: string | null;
  vendorId?: string | null;
  productId?: string | null;
  status: string;
  detail?: string | null;
}

export interface NativeBluetoothSnapshot {
  id: string;
  name: string;
  isConnected: boolean;
  batteryPercentage: number | null;
  batteryStatus: string;
  connectionType: string;
}

export interface NativeMediaSnapshot {
  hasSession: boolean;
  title: string;
  artist: string;
  album: string;
  sourceApp: string;
  isPlaying: boolean;
  positionSec: number;
  durationSec: number;
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
}

export interface NativeSnapshotPayload {
  type: 'NATIVE_SNAPSHOT';
  radioState: string;
  laptopBattery: {
    percentage: number | null;
    isCharging: boolean;
    status: string;
  };
  ports: NativePortEntry[];
  bluetoothDevices: NativeBluetoothSnapshot[];
  media?: NativeMediaSnapshot;
  timestamp: string;
}

interface WebView2Bridge {
  postMessage: (message: unknown) => void;
  addEventListener: (
    type: 'message',
    listener: (event: { data: unknown }) => void
  ) => void;
  removeEventListener: (
    type: 'message',
    listener: (event: { data: unknown }) => void
  ) => void;
}

function getWebViewBridge(): WebView2Bridge | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as { chrome?: { webview?: WebView2Bridge } };
  return win.chrome?.webview ?? null;
}

export function isWindowsDesktopHost(): boolean {
  return getWebViewBridge() !== null;
}

export function postNativeMessage(message: Record<string, unknown>): void {
  getWebViewBridge()?.postMessage(message);
}

export function subscribeNativeMessages(
  handler: (payload: Record<string, unknown>) => void
): () => void {
  const bridge = getWebViewBridge();
  if (!bridge) return () => {};
  const listener = (event: { data: unknown }) => {
    if (event.data && typeof event.data === 'object') {
      handler(event.data as Record<string, unknown>);
    }
  };
  bridge.addEventListener('message', listener);
  return () => bridge.removeEventListener('message', listener);
}
