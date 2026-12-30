import { evaluateBatteryAlerts } from './batteryEngine';
import type {
  AutomationHistoryEntry,
  AutomationRule,
  BatteryReadingPoint,
  DeviceRecord,
} from './types';

/**
 * Checks whether a local HH:MM clock falls within a quiet-hours window
 * (handles overnight windows such as 22:00 -> 07:00).
 */
export function isWithinQuietHours(
  currentHHMM: string,
  startHHMM: string,
  endHHMM: string
): boolean {
  const toMinutes = (t: string) => {
    const [h, m] = t.split(':').map((n) => parseInt(n, 10));
    if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
    return h * 60 + m;
  };
  const cur = toMinutes(currentHHMM);
  const start = toMinutes(startHHMM);
  const end = toMinutes(endHHMM);
  if (start === end) return false;
  if (start < end) return cur >= start && cur < end;
  return cur >= start || cur < end;
}

/**
 * Evaluates enabled automation rules transparently against the current device set.
 * Never mutates OS settings or pairs hardware automatically.
 */
export function evaluateAutomations(
  rules: AutomationRule[],
  devices: DeviceRecord[],
  options: {
    nowIso?: string;
    currentHHMM?: string;
    quietHoursStart?: string;
    quietHoursEnd?: string;
    criticalThreshold?: number;
  } = {}
): AutomationHistoryEntry[] {
  const nowIso = options.nowIso ?? new Date().toISOString();
  const entries: AutomationHistoryEntry[] = [];
  const alerts = evaluateBatteryAlerts(devices, {
    criticalThreshold: options.criticalThreshold ?? 15,
  });

  for (const rule of rules) {
    if (!rule.enabled) continue;

    if (rule.trigger === 'quiet_hours') {
      const active = isWithinQuietHours(
        options.currentHHMM ?? '12:00',
        options.quietHoursStart ?? '22:00',
        options.quietHoursEnd ?? '07:00'
      );
      if (active) {
        entries.push({
          id: `auto-${rule.id}-${Date.now()}`,
          ruleId: rule.id,
          ruleName: rule.name,
          outcome: 'Notifications muted while inside configured quiet hours window.',
          timestamp: nowIso,
        });
      }
      continue;
    }

    const scopeDevices = rule.targetDeviceId
      ? devices.filter((d) => d.id === rule.targetDeviceId)
      : devices;

    if (rule.trigger === 'battery_below' || rule.trigger === 'battery_critical') {
      const limit = rule.thresholdPercentage ?? (rule.trigger === 'battery_critical' ? 15 : 20);
      for (const dev of scopeDevices) {
        if (dev.connectionState !== 'Connected') continue;
        for (const comp of dev.components) {
          if (
            comp.isAvailable &&
            comp.batteryPercentage !== null &&
            comp.chargingStatus !== 'Charging' &&
            comp.batteryPercentage <= limit
          ) {
            entries.push({
              id: `auto-${rule.id}-${comp.componentId}`,
              ruleId: rule.id,
              ruleName: rule.name,
              outcome: `Matched ${dev.name} · ${comp.componentName} at ${comp.batteryPercentage}% (<= ${limit}%).`,
              timestamp: nowIso,
            });
          }
        }
      }
      continue;
    }

    if (rule.trigger === 'device_disconnected') {
      for (const dev of scopeDevices) {
        if (dev.connectionState === 'Disconnected') {
          entries.push({
            id: `auto-${rule.id}-${dev.id}`,
            ruleId: rule.id,
            ruleName: rule.name,
            outcome: `Logged disconnect state for ${dev.name}.`,
            timestamp: nowIso,
          });
        }
      }
      continue;
    }

    if (rule.trigger === 'stale_reading') {
      const stale = alerts.filter(
        (a) =>
          a.severity === 'Stale Battery' &&
          (!rule.targetDeviceId || a.deviceId === rule.targetDeviceId)
      );
      for (const s of stale) {
        entries.push({
          id: `auto-${rule.id}-${s.componentId}`,
          ruleId: rule.id,
          ruleName: rule.name,
          outcome: s.message,
          timestamp: nowIso,
        });
      }
    }
  }

  return entries;
}

/**
 * Generates RFC 4180 CSV export of battery history points.
 */
export function exportBatteryHistoryCsv(points: BatteryReadingPoint[]): string {
  const escape = (val: string | number | null) => {
    const str = val === null ? '' : String(val);
    if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  };
  const header = 'timestamp,device_id,component_id,component_name,battery_percentage,charging_status';
  const rows = points.map((p) =>
    [
      p.timestamp,
      p.deviceId,
      p.componentId,
      p.componentName,
      p.percentage,
      p.chargingStatus,
    ]
      .map(escape)
      .join(',')
  );
  return [header, ...rows].join('\n');
}
