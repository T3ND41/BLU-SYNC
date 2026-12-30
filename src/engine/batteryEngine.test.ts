import test from 'node:test';
import assert from 'node:assert/strict';
import {
  alertsToNotifications,
  computeDashboardSummary,
  describeRssiProximity,
  evaluateBatteryAlerts,
  filterAndSortDevices,
  formatBatteryValue,
  resolveComponentStatus,
  sanitizeBatteryPercentage,
} from './batteryEngine';
import { INITIAL_DEVICES } from './seedData';
import type { DeviceRecord } from './types';

test('1. earbuds with three separate readings remain independent', () => {
  const pods = INITIAL_DEVICES.find((d) => d.id === 'dev-earbuds-3comp')!;
  assert.equal(pods.components.length, 3);
  assert.equal(pods.components[0].batteryPercentage, 92);
  assert.equal(pods.components[1].batteryPercentage, 87);
  assert.equal(pods.components[2].batteryPercentage, 64);
  assert.equal(pods.components[2].chargingStatus, 'Charging');
});

test('2. earbuds with two readings keep missing case as null (never 0%)', () => {
  const xm5 = INITIAL_DEVICES.find((d) => d.id === 'dev-earbuds-2comp')!;
  const caseComp = xm5.components.find((c) => c.componentType === 'Charging Case')!;
  assert.equal(caseComp.batteryPercentage, null);
  assert.equal(formatBatteryValue(caseComp.batteryPercentage, caseComp.batteryStatus), 'Unavailable');
});

test('3. earbuds with shared single reading display cleanly', () => {
  const shared: DeviceRecord = {
    ...INITIAL_DEVICES[2],
    id: 'test-shared-buds',
    category: 'Earbuds',
    components: [
      {
        ...INITIAL_DEVICES[2].components[0],
        componentId: 'shared-1',
        componentName: 'Shared Earbuds Battery',
        componentType: 'Shared Device',
        batteryPercentage: 55,
      },
    ],
  };
  assert.equal(shared.components.length, 1);
  assert.equal(formatBatteryValue(shared.components[0].batteryPercentage, 'Available'), '55%');
});

test('4. earbuds with no battery support show Unsupported and never trigger low battery alert', () => {
  const unsupported = INITIAL_DEVICES.find((d) => d.id === 'dev-earbuds-unsupported')!;
  const alerts = evaluateBatteryAlerts([unsupported]);
  assert.equal(alerts.length, 0);
  const comp = unsupported.components[0];
  assert.equal(formatBatteryValue(comp.batteryPercentage, comp.batteryStatus), 'Unsupported');
});

test('5. multiple independent controllers are never merged', () => {
  const controllers = INITIAL_DEVICES.filter((d) => d.category === 'Controller');
  assert.equal(controllers.length, 3);
  assert.deepEqual(
    controllers.map((c) => c.components[0].batteryPercentage),
    [88, 51, 12]
  );
  const alerts = evaluateBatteryAlerts(controllers, { criticalThreshold: 15 });
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].deviceId, 'dev-ctrl-3');
  assert.equal(alerts[0].severity, 'Critical Battery');
});

test('6. keyboard and mouse on same USB receiver keep independent records', () => {
  const mouse = INITIAL_DEVICES.find((d) => d.id === 'dev-mouse-logi')!;
  const kb = INITIAL_DEVICES.find((d) => d.id === 'dev-kb-keychron')!;
  assert.notEqual(mouse.id, kb.id);
  assert.equal(mouse.components[0].batteryPercentage, 68);
  assert.equal(kb.components[0].batteryPercentage, 95);
  assert.equal(kb.components[0].chargingStatus, 'Charging');
});

test('7. single-battery headset resolves nominal status correctly', () => {
  const wh = INITIAL_DEVICES.find((d) => d.id === 'dev-headset-single')!;
  const res = resolveComponentStatus(wh.components[0], true);
  assert.equal(res.percentage, 76);
  assert.equal(res.stale, false);
  assert.equal(res.status, 'Discharging');
});

test('8. multi-speaker device supports 4+ dynamic components (no fixed limit of 3)', () => {
  const rig = INITIAL_DEVICES.find((d) => d.id === 'dev-speaker-multi')!;
  assert.ok(rig.components.length >= 4);
  const dock = rig.components.find((c) => c.componentType === 'Dock')!;
  assert.equal(resolveComponentStatus(dock, true).status, 'Fully Charged');
});

test('9. stale readings are detected accurately', () => {
  const watch = INITIAL_DEVICES.find((d) => d.id === 'dev-watch-stale')!;
  const res = resolveComponentStatus(watch.components[0], true, { staleAfterMinutes: 30 });
  assert.equal(res.stale, true);
  assert.equal(res.status, 'Stale');
  const alerts = evaluateBatteryAlerts([watch], { staleAfterMinutes: 30 });
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].severity, 'Stale Battery');
});

test('10 & 11. disconnected device keeps last known reading and restores cleanly on reconnect', () => {
  const viper = INITIAL_DEVICES.find((d) => d.id === 'dev-razer-disconnected')!;
  const discStatus = resolveComponentStatus(viper.components[0], false);
  assert.equal(discStatus.percentage, 47);
  assert.equal(discStatus.label, 'Last known');

  const reconnected = resolveComponentStatus(
    { ...viper.components[0], isStale: false, lastUpdated: new Date().toISOString(), chargingStatus: 'Discharging' },
    true
  );
  assert.equal(reconnected.status, 'Discharging');
  assert.equal(reconnected.stale, false);
});

test('12. invalid or out-of-range battery readings are sanitized to null', () => {
  assert.equal(sanitizeBatteryPercentage(undefined), null);
  assert.equal(sanitizeBatteryPercentage(null), null);
  assert.equal(sanitizeBatteryPercentage(Number.NaN), null);
  assert.equal(sanitizeBatteryPercentage(-5), null);
  assert.equal(sanitizeBatteryPercentage(142), null);
  assert.equal(sanitizeBatteryPercentage(88.6), 89);
});

test('dashboard summary counts match actual device states', () => {
  const summary = computeDashboardSummary(INITIAL_DEVICES, { criticalThreshold: 15, staleAfterMinutes: 30 });
  assert.equal(summary.totalKnown, INITIAL_DEVICES.length);
  assert.equal(summary.connected, INITIAL_DEVICES.filter((d) => d.connectionState === 'Connected').length);
  assert.equal(summary.lowBatteryDevices, 2); // XM5 Left (18%) and Controller 3 (12%)
  assert.ok(summary.chargingComponents.length >= 2);
});

test('RSSI proximity helper never reports GPS and handles null', () => {
  assert.equal(describeRssiProximity(null).percentStrength, 0);
  assert.match(describeRssiProximity(-48).approxDistance, /RSSI estimate/i);
});

test('filterAndSortDevices matches smart group category automatically', () => {
  const ungroupedCtrl: DeviceRecord = {
    ...INITIAL_DEVICES.find((d) => d.category === 'Controller')!,
    id: 'dev-ctrl-ungrouped',
    groupIds: [],
  };
  const matched = filterAndSortDevices(
    [...INITIAL_DEVICES, ungroupedCtrl],
    '',
    { groupId: 'grp-smart-controllers', smartGroupCategory: 'Controller' }
  );
  assert.ok(matched.some((d) => d.id === 'dev-ctrl-ungrouped'));
  assert.ok(matched.every((d) => d.category === 'Controller'));
});

test('alertsToNotifications generates unique IDs after an existing alert is marked read', () => {
  const alerts = evaluateBatteryAlerts(INITIAL_DEVICES, { criticalThreshold: 15, staleAfterMinutes: 30 });
  const firstBatch = alertsToNotifications(alerts, []);
  assert.ok(firstBatch.length > 0);
  const markedRead = firstBatch.map((n) => ({ ...n, read: true }));
  const secondBatch = alertsToNotifications(alerts, markedRead);
  assert.equal(secondBatch.length, firstBatch.length);
  for (const item of secondBatch) {
    assert.ok(!markedRead.some((prev) => prev.id === item.id));
  }
});

