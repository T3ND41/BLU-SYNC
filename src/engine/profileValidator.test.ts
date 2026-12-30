import test from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE_VALID_PROFILE_JSON, validateCommunityProfile } from './profileValidator';
import { evaluateAutomations, exportBatteryHistoryCsv, isWithinQuietHours } from './automationEngine';
import { INITIAL_AUTOMATIONS, INITIAL_BATTERY_HISTORY, INITIAL_DEVICES } from './seedData';

test('accepts valid declarative community profile with identity matchers', () => {
  const result = validateCommunityProfile(SAMPLE_VALID_PROFILE_JSON);
  assert.equal(result.valid, true);
  assert.equal(result.errors.length, 0);
  assert.equal(result.profile?.source, 'Community Imported');
  assert.equal(result.profile?.manufacturer, 'Anker Soundcore');
});

test('rejects profiles containing executable code or unsafe keys', () => {
  const malicious = JSON.stringify({
    manufacturer: 'EvilCorp',
    model: 'ExploitBuds',
    connectionType: 'Bluetooth LE',
    script: 'powershell -c whoami',
    identityMatchers: { vendorId: '0x1234', productId: '0x5678', serviceUuids: ['180f'] },
  });
  const result = validateCommunityProfile(malicious);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.includes('script')));
});

test('rejects profiles without strong hardware identity matchers', () => {
  const weak = JSON.stringify({
    manufacturer: 'NoMatch',
    model: 'Generic',
    connectionType: 'Bluetooth LE',
  });
  const result = validateCommunityProfile(weak);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.includes('identityMatchers')));
});

test('handles overnight quiet hours correctly', () => {
  assert.equal(isWithinQuietHours('23:30', '22:00', '07:00'), true);
  assert.equal(isWithinQuietHours('06:15', '22:00', '07:00'), true);
  assert.equal(isWithinQuietHours('14:00', '22:00', '07:00'), false);
});

test('evaluates enabled automations transparently and exports CSV', () => {
  const history = evaluateAutomations(INITIAL_AUTOMATIONS, INITIAL_DEVICES, {
    currentHHMM: '23:00',
    quietHoursStart: '22:00',
    quietHoursEnd: '07:00',
    criticalThreshold: 15,
  });
  assert.ok(history.some((h) => h.ruleName.includes('Critical')));
  assert.ok(history.some((h) => h.ruleName.includes('Quiet Hours')));

  const csv = exportBatteryHistoryCsv(INITIAL_BATTERY_HISTORY.slice(0, 3));
  const lines = csv.split('\n');
  assert.equal(lines.length, 4);
  assert.match(lines[0], /battery_percentage/);
});
