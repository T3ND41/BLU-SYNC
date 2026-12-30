import type {
  BatteryReadingPoint,
  BatteryStatus,
  DeviceComponent,
  DeviceRecord,
  DiagnosticsIssue,
  NotificationItem,
} from './types';

export interface BatteryEvaluationOptions {
  nowMs?: number;
  staleAfterMinutes?: number;
  criticalThreshold?: number;
}

export interface BatteryAlert {
  deviceId: string;
  deviceName: string;
  componentId: string;
  componentName: string;
  severity: 'Low Battery' | 'Critical Battery' | 'Stale Battery';
  percentage: number | null;
  threshold: number;
  message: string;
}

/**
 * Validates raw percentage readings. Returns null for missing, NaN, infinite,
 * or out-of-range values so invalid data is never coerced to 0%.
 */
export function sanitizeBatteryPercentage(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return null;
  if (raw < 0 || raw > 100) return null;
  return Math.round(raw);
}

/**
 * Formats a nullable battery percentage strictly for UI display.
 * Never renders missing data as "0%".
 */
export function formatBatteryValue(
  percentage: number | null,
  status: BatteryStatus
): string {
  const safe = sanitizeBatteryPercentage(percentage);
  if (safe === null) {
    if (status === 'Unsupported') return 'Unsupported';
    if (status === 'Unavailable') return 'Unavailable';
    return 'Unknown';
  }
  return `${safe}%`;
}

/**
 * Determines whether a component's last reading is older than the stale threshold.
 */
export function isReadingStale(
  component: DeviceComponent,
  nowMs: number = Date.now(),
  staleAfterMinutes: number = 30
): boolean {
  if (!component.isAvailable || component.batteryPercentage === null) return false;
  if (!component.lastUpdated) return true;
  const parsed = Date.parse(component.lastUpdated);
  if (Number.isNaN(parsed)) return true;
  return nowMs - parsed > staleAfterMinutes * 60_000;
}

/**
 * Derives effective battery status without discarding raw unavailable/unsupported states
 * and without conflating disconnected devices with 0% charge.
 */
export function resolveComponentStatus(
  component: DeviceComponent,
  parentConnected: boolean,
  options: BatteryEvaluationOptions = {}
): {
  percentage: number | null;
  status: BatteryStatus;
  stale: boolean;
  label: string;
} {
  const safePct = sanitizeBatteryPercentage(component.batteryPercentage);

  if (component.batteryStatus === 'Unsupported' || component.batterySource === 'Unavailable') {
    return {
      percentage: null,
      status: 'Unsupported',
      stale: false,
      label: 'Unsupported',
    };
  }

  if (!component.isAvailable || safePct === null) {
    const isExplicitlyUnavailable =
      component.batteryStatus === 'Unavailable' ||
      component.connectionStatus === 'Unavailable' ||
      !parentConnected;
    return {
      percentage: null,
      status: isExplicitlyUnavailable ? 'Unavailable' : 'Unknown',
      stale: false,
      label: isExplicitlyUnavailable ? 'Unavailable' : 'Unknown',
    };
  }

  const stale =
    component.isStale ||
    isReadingStale(component, options.nowMs ?? Date.now(), options.staleAfterMinutes ?? 30);

  if (!parentConnected) {
    return {
      percentage: safePct,
      status: 'Stale',
      stale: true,
      label: 'Last known',
    };
  }

  if (component.chargingStatus === 'Full' || (safePct === 100 && component.chargingStatus === 'Charging')) {
    return {
      percentage: safePct,
      status: 'Fully Charged',
      stale,
      label: stale ? 'Stale · Full' : 'Fully charged',
    };
  }

  if (component.chargingStatus === 'Charging') {
    return {
      percentage: safePct,
      status: 'Charging',
      stale,
      label: stale ? 'Stale · Charging' : 'Charging',
    };
  }

  if (stale) {
    return {
      percentage: safePct,
      status: 'Stale',
      stale: true,
      label: 'Stale reading',
    };
  }

  return {
    percentage: safePct,
    status: component.chargingStatus === 'Discharging' ? 'Discharging' : 'Available',
    stale: false,
    label: component.chargingStatus === 'Discharging' ? 'Discharging' : 'Available',
  };
}

/**
 * Evaluates independent per-component alerts.
 * Critical guardrail: missing/unsupported/null readings NEVER trigger low battery alerts.
 */
export function evaluateBatteryAlerts(
  devices: DeviceRecord[],
  options: BatteryEvaluationOptions = {}
): BatteryAlert[] {
  const alerts: BatteryAlert[] = [];
  const criticalThreshold = options.criticalThreshold ?? 15;
  const nowMs = options.nowMs ?? Date.now();
  const staleAfterMinutes = options.staleAfterMinutes ?? 30;

  for (const device of devices) {
    const deviceLabel = device.customLabel?.trim() || device.name;
    const isConnected = device.connectionState === 'Connected';

    for (const comp of device.components) {
      if (!comp.notificationsEnabled) continue;

      const resolved = resolveComponentStatus(comp, isConnected, {
        nowMs,
        staleAfterMinutes,
        criticalThreshold,
      });

      // Never treat missing/unavailable/unsupported data as low battery
      if (resolved.percentage === null) continue;

      // Do not spam low-battery warnings for actively charging components
      if (
        isConnected &&
        resolved.status !== 'Charging' &&
        resolved.status !== 'Fully Charged'
      ) {
        if (resolved.percentage <= criticalThreshold) {
          alerts.push({
            deviceId: device.id,
            deviceName: deviceLabel,
            componentId: comp.componentId,
            componentName: comp.componentName,
            severity: 'Critical Battery',
            percentage: resolved.percentage,
            threshold: criticalThreshold,
            message: `${deviceLabel} · ${comp.componentName} is critically low at ${resolved.percentage}% (threshold ${criticalThreshold}%).`,
          });
          continue;
        }
        if (resolved.percentage < comp.lowBatteryThreshold) {
          alerts.push({
            deviceId: device.id,
            deviceName: deviceLabel,
            componentId: comp.componentId,
            componentName: comp.componentName,
            severity: 'Low Battery',
            percentage: resolved.percentage,
            threshold: comp.lowBatteryThreshold,
            message: `${deviceLabel} · ${comp.componentName} is at ${resolved.percentage}% (below ${comp.lowBatteryThreshold}% threshold).`,
          });
          continue;
        }
      }

      if (isConnected && resolved.stale) {
        alerts.push({
          deviceId: device.id,
          deviceName: deviceLabel,
          componentId: comp.componentId,
          componentName: comp.componentName,
          severity: 'Stale Battery',
          percentage: resolved.percentage,
          threshold: staleAfterMinutes,
          message: `${deviceLabel} · ${comp.componentName} has not reported a fresh battery reading in over ${staleAfterMinutes} min.`,
        });
      }
    }
  }

  return alerts;
}

/**
 * Counts dashboard summary metrics accurately without conflating separate
 * controllers or missing battery data with low battery devices.
 */
export function computeDashboardSummary(
  devices: DeviceRecord[],
  options: BatteryEvaluationOptions = {}
) {
  const alerts = evaluateBatteryAlerts(devices, options);
  const lowBatteryDeviceIds = new Set(
    alerts
      .filter((a) => a.severity === 'Low Battery' || a.severity === 'Critical Battery')
      .map((a) => a.deviceId)
  );
  const chargingComponents = devices.flatMap((d) =>
    d.components
      .filter(
        (c) =>
          d.connectionState === 'Connected' &&
          c.isAvailable &&
          c.chargingStatus === 'Charging' &&
          sanitizeBatteryPercentage(c.batteryPercentage) !== null
      )
      .map((c) => ({ device: d, component: c }))
  );

  return {
    totalKnown: devices.length,
    connected: devices.filter((d) => d.connectionState === 'Connected').length,
    disconnected: devices.filter((d) => d.connectionState !== 'Connected').length,
    lowBatteryDevices: lowBatteryDeviceIds.size,
    lowBatteryComponents: alerts.filter(
      (a) => a.severity === 'Low Battery' || a.severity === 'Critical Battery'
    ).length,
    chargingComponents,
    alerts,
  };
}

/**
 * Filters and sorts devices by search term, category, connection state, or favourite.
 */
export function filterAndSortDevices(
  devices: DeviceRecord[],
  query: string,
  filters: {
    category?: string;
    connection?: string;
    favouritesOnly?: boolean;
    groupId?: string;
    smartGroupCategory?: string;
  },
  sortBy: 'name' | 'connected' | 'lowestBattery' | 'recent' = 'connected'
): DeviceRecord[] {
  const q = query.trim().toLowerCase();

  const filtered = devices.filter((d) => {
    if (filters.favouritesOnly && !d.isFavourite) return false;
    if (filters.category && filters.category !== 'All' && d.category !== filters.category) {
      return false;
    }
    if (
      filters.connection &&
      filters.connection !== 'All' &&
      d.connectionState !== filters.connection
    ) {
      return false;
    }
    if (filters.groupId && filters.groupId !== 'All') {
      const matchesExplicit = d.groupIds.includes(filters.groupId);
      const matchesSmart =
        Boolean(filters.smartGroupCategory) && d.category === filters.smartGroupCategory;
      if (!matchesExplicit && !matchesSmart) return false;
    }
    if (!q) return true;
    return (
      d.name.toLowerCase().includes(q) ||
      (d.customLabel?.toLowerCase().includes(q) ?? false) ||
      d.manufacturer.toLowerCase().includes(q) ||
      d.model.toLowerCase().includes(q) ||
      d.category.toLowerCase().includes(q) ||
      d.connectionType.toLowerCase().includes(q) ||
      d.components.some((c) => c.componentName.toLowerCase().includes(q))
    );
  });

  return [...filtered].sort((a, b) => {
    if (sortBy === 'name') return a.name.localeCompare(b.name);
    if (sortBy === 'recent') {
      return Date.parse(b.lastDetectedAt) - Date.parse(a.lastDetectedAt);
    }
    if (sortBy === 'lowestBattery') {
      const minPct = (d: DeviceRecord) => {
        const vals = d.components
          .map((c) => sanitizeBatteryPercentage(c.batteryPercentage))
          .filter((v): v is number => v !== null);
        return vals.length ? Math.min(...vals) : Number.POSITIVE_INFINITY;
      };
      return minPct(a) - minPct(b);
    }
    // Default: Connected first, then favourites, then alphabetical
    const connScore = (d: DeviceRecord) => (d.connectionState === 'Connected' ? 0 : 1);
    const diff = connScore(a) - connScore(b);
    if (diff !== 0) return diff;
    if (a.isFavourite !== b.isFavourite) return a.isFavourite ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

/**
 * Computes approximate RSSI proximity bucket with clear caveat that Bluetooth RSSI is not GPS.
 */
export function describeRssiProximity(rssiDbm: number | null): {
  label: string;
  approxDistance: string;
  percentStrength: number;
} {
  if (rssiDbm === null || !Number.isFinite(rssiDbm)) {
    return { label: 'Out of range', approxDistance: 'No signal', percentStrength: 0 };
  }
  const clamped = Math.max(-100, Math.min(-30, rssiDbm));
  const percentStrength = Math.round(((clamped + 100) / 70) * 100);

  if (rssiDbm >= -50) {
    return { label: 'Immediate', approxDistance: 'Approx. < 1 m (RSSI estimate)', percentStrength };
  }
  if (rssiDbm >= -65) {
    return { label: 'Near', approxDistance: 'Approx. 1–4 m (RSSI estimate)', percentStrength };
  }
  if (rssiDbm >= -80) {
    return { label: 'Across room', approxDistance: 'Approx. 4–10 m (RSSI estimate)', percentStrength };
  }
  return { label: 'Weak signal', approxDistance: 'Approx. > 10 m or obstructed', percentStrength };
}

/**
 * Generates actionable diagnostics issues from real device states and reading history.
 */
export function analyzeDiagnostics(
  devices: DeviceRecord[],
  options: BatteryEvaluationOptions = {}
): DiagnosticsIssue[] {
  const issues: DiagnosticsIssue[] = [];
  const nowMs = options.nowMs ?? Date.now();
  const staleAfter = options.staleAfterMinutes ?? 30;

  for (const device of devices) {
    const label = device.customLabel?.trim() || device.name;

    if (device.components.every((c) => c.batteryStatus === 'Unsupported')) {
      issues.push({
        id: `diag-unsup-${device.id}`,
        severity: 'Info',
        deviceId: device.id,
        deviceName: label,
        category: 'Unsupported Services',
        summary: `${label} does not expose battery GATT or HID power descriptors.`,
        recommendation:
          'Check the Compatibility Centre or vendor companion app. BlueSync keeps readings marked as Unsupported rather than guessing values.',
      });
    }

    for (const c of device.components) {
      if (device.connectionState === 'Connected' && isReadingStale(c, nowMs, staleAfter)) {
        issues.push({
          id: `diag-stale-${c.componentId}`,
          severity: 'Warning',
          deviceId: device.id,
          deviceName: label,
          category: 'Stale Battery Data',
          summary: `${c.componentName} battery data is older than ${staleAfter} minutes.`,
          recommendation:
            'Trigger a manual refresh, wake the peripheral, or check if Windows suspended the Bluetooth LE GATT channel.',
        });
      }
    }

    if (device.connectionState === 'Unavailable') {
      issues.push({
        id: `diag-err-${device.id}`,
        severity: 'Error',
        deviceId: device.id,
        deviceName: label,
        category: 'Integration Failure',
        summary: `${device.integrationProvider} cannot reach ${label}.`,
        recommendation:
          'Reconnect the USB receiver or confirm the Bluetooth radio is enabled in Windows Settings.',
      });
    }
  }

  return issues;
}

/**
 * Formats a concise historical discharge note without falsely claiming physical battery health.
 */
export function summarizeBatteryTrend(points: BatteryReadingPoint[]): string {
  const numeric = points.filter((p) => sanitizeBatteryPercentage(p.percentage) !== null);
  if (numeric.length < 2) {
    return 'Not enough historical readings to summarize charge trends.';
  }
  const first = numeric[0].percentage as number;
  const last = numeric[numeric.length - 1].percentage as number;
  const delta = last - first;
  if (delta === 0) {
    return 'Observed percentage remained steady across the selected window. BlueSync does not estimate physical cell health from percentage alone.';
  }
  const direction = delta < 0 ? `decreased by ${Math.abs(delta)}%` : `increased by ${delta}%`;
  return `Observed percentage ${direction} across ${numeric.length} logged points. Note: percentage history does not measure physical lithium-ion wear.`;
}

/**
 * Builds deduplicated NotificationItem entries from active battery alerts.
 */
export function alertsToNotifications(
  alerts: BatteryAlert[],
  existing: NotificationItem[],
  nowIso: string = new Date().toISOString()
): NotificationItem[] {
  const additions: NotificationItem[] = [];
  for (const alert of alerts) {
    const duplicate = existing.some(
      (n) =>
        !n.read &&
        n.deviceId === alert.deviceId &&
        n.componentId === alert.componentId &&
        n.kind === alert.severity
    );
    if (!duplicate) {
      const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      additions.push({
        id: `notif-${alert.componentId}-${alert.severity.replace(/\s+/g, '-').toLowerCase()}-${suffix}`,
        kind: alert.severity,
        title: `${alert.severity}: ${alert.deviceName}`,
        message: alert.message,
        deviceId: alert.deviceId,
        componentId: alert.componentId,
        timestamp: nowIso,
        read: false,
      });
    }
  }
  return additions;
}
