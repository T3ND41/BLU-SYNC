import type { CompatibilityProfile, ConnectionType, SupportStatus } from './types';

export interface ProfileValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  profile?: CompatibilityProfile;
}

const ALLOWED_CONNECTION_TYPES: ConnectionType[] = [
  'Bluetooth LE',
  'Bluetooth Classic',
  'USB 2.4 GHz Receiver',
  'HID Wireless',
  'Xbox Wireless Adapter',
  'Manufacturer Dongle',
];

const ALLOWED_SUPPORT_STATUSES: SupportStatus[] = [
  'Fully Supported',
  'Partially Supported',
  'Basic Detection',
  'Experimental',
  'Unsupported',
  'Not Tested',
];

const FORBIDDEN_KEYS = new Set([
  'script',
  'exec',
  'eval',
  'code',
  'command',
  'shell',
  '__proto__',
  'constructor',
  'prototype',
  'dll',
  'executable',
  'powershell',
]);

const UUID_REGEX = /^[0-9a-f]{4}$|^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEX_ID_REGEX = /^(0x)?[0-9a-f]{4}$/i;

function scanForForbiddenKeys(obj: unknown, path = 'root', found: string[] = []): string[] {
  if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(k.toLowerCase())) {
        found.push(`Disallowed executable/unsafe field "${path}.${k}"`);
      }
      scanForForbiddenKeys(v, `${path}.${k}`, found);
    }
  } else if (Array.isArray(obj)) {
    obj.forEach((item, idx) => scanForForbiddenKeys(item, `${path}[${idx}]`, found));
  }
  return found;
}

function isSafeString(value: unknown, maxLen = 180): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLen) return false;
  return !/<script|javascript:|onerror=|onload=/i.test(trimmed);
}

/**
 * Strictly validates a declarative JSON community compatibility profile.
 * Never executes arbitrary code and requires hardware identity matchers.
 */
export function validateCommunityProfile(rawJson: string): ProfileValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!rawJson.trim()) {
    return { valid: false, errors: ['Profile JSON input is empty.'], warnings };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return {
      valid: false,
      errors: [`Invalid JSON syntax: ${(err as Error).message}`],
      warnings,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      valid: false,
      errors: ['Profile must be a single JSON object.'],
      warnings,
    };
  }

  const forbidden = scanForForbiddenKeys(parsed);
  if (forbidden.length > 0) {
    errors.push(...forbidden);
  }

  const rec = parsed as Record<string, unknown>;

  if (!isSafeString(rec.manufacturer, 80)) {
    errors.push('Missing or invalid "manufacturer" string.');
  }
  if (!isSafeString(rec.model, 100)) {
    errors.push('Missing or invalid "model" string.');
  }
  if (!isSafeString(rec.productFamily, 80)) {
    warnings.push('"productFamily" omitted; defaulting to "General Accessory".');
  }
  if (
    typeof rec.connectionType !== 'string' ||
    !ALLOWED_CONNECTION_TYPES.includes(rec.connectionType as ConnectionType)
  ) {
    errors.push(`"connectionType" must be one of: ${ALLOWED_CONNECTION_TYPES.join(', ')}.`);
  }

  const testingStatus: SupportStatus =
    typeof rec.testingStatus === 'string' &&
    ALLOWED_SUPPORT_STATUSES.includes(rec.testingStatus as SupportStatus)
      ? (rec.testingStatus as SupportStatus)
      : 'Experimental';

  if (typeof rec.testingStatus !== 'string') {
    warnings.push('"testingStatus" omitted; imported profiles default to "Experimental".');
  }

  const matchers = rec.identityMatchers as Record<string, unknown> | undefined;
  const serviceUuids: string[] = [];
  let vendorId: string | undefined;
  let productId: string | undefined;

  if (!matchers || typeof matchers !== 'object') {
    errors.push(
      'Missing "identityMatchers" object. Strong hardware identity checks (VID/PID or GATT Service UUIDs) are required before applying any community profile.'
    );
  } else {
    if (matchers.vendorId !== undefined) {
      if (typeof matchers.vendorId === 'string' && HEX_ID_REGEX.test(matchers.vendorId)) {
        vendorId = matchers.vendorId.toLowerCase();
      } else {
        errors.push('"identityMatchers.vendorId" must be a 4-digit hex ID (e.g. "0x046d").');
      }
    }
    if (matchers.productId !== undefined) {
      if (typeof matchers.productId === 'string' && HEX_ID_REGEX.test(matchers.productId)) {
        productId = matchers.productId.toLowerCase();
      } else {
        errors.push('"identityMatchers.productId" must be a 4-digit hex ID (e.g. "0xb034").');
      }
    }
    if (Array.isArray(matchers.serviceUuids)) {
      for (const u of matchers.serviceUuids) {
        if (typeof u === 'string' && UUID_REGEX.test(u.trim())) {
          serviceUuids.push(u.trim().toLowerCase());
        } else {
          errors.push(`Invalid GATT service UUID "${String(u)}".`);
        }
      }
    }
    if (!vendorId && !productId && serviceUuids.length === 0) {
      errors.push(
        'Provide at least one strong identity matcher: vendorId/productId pair or a valid GATT service UUID.'
      );
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors, warnings };
  }

  const slug = `${String(rec.manufacturer)}-${String(rec.model)}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const profile: CompatibilityProfile = {
    id: `community-${slug}-${Date.now().toString(36)}`,
    manufacturer: String(rec.manufacturer).trim(),
    productFamily: isSafeString(rec.productFamily, 80)
      ? rec.productFamily.trim()
      : 'General Accessory',
    model: String(rec.model).trim(),
    hardwareRevision: isSafeString(rec.hardwareRevision, 40)
      ? rec.hardwareRevision.trim()
      : 'Any',
    connectionType: rec.connectionType as ConnectionType,
    detectionMethod: isSafeString(rec.detectionMethod, 120)
      ? rec.detectionMethod.trim()
      : 'Declarative GATT/HID descriptor match',
    batterySupport: Boolean(rec.batterySupport),
    componentBatterySupport: Boolean(rec.componentBatterySupport),
    chargingCaseSupport: Boolean(rec.chargingCaseSupport),
    advancedControls: Array.isArray(rec.advancedControls)
      ? rec.advancedControls
          .filter((item): item is string => isSafeString(item, 50))
          .slice(0, 12)
      : [],
    integrationProvider: isSafeString(rec.integrationProvider, 80)
      ? rec.integrationProvider.trim()
      : 'Community Declarative Profile',
    firmwareRequirements: isSafeString(rec.firmwareRequirements, 80)
      ? rec.firmwareRequirements.trim()
      : 'Not specified',
    testingStatus,
    knownLimitations: isSafeString(rec.knownLimitations, 260)
      ? rec.knownLimitations.trim()
      : 'Community-submitted profile. Verify on physical hardware before relying on readings.',
    source: 'Community Imported',
    identityMatchers: {
      vendorId,
      productId,
      serviceUuids,
    },
  };

  return { valid: true, errors: [], warnings, profile };
}

export const SAMPLE_VALID_PROFILE_JSON = JSON.stringify(
  {
    manufacturer: 'Anker Soundcore',
    productFamily: 'Liberty',
    model: 'Liberty 4 NC',
    hardwareRevision: 'Rev B',
    connectionType: 'Bluetooth LE',
    detectionMethod: 'Bluetooth GATT Battery Service (0x180F)',
    batterySupport: true,
    componentBatterySupport: true,
    chargingCaseSupport: true,
    advancedControls: ['ANC Toggle', 'Transparency Mode'],
    integrationProvider: 'Community Declarative Profile',
    firmwareRequirements: 'v3.2+',
    testingStatus: 'Experimental',
    knownLimitations: 'Case battery updates only while lid is open.',
    identityMatchers: {
      vendorId: '0x291a',
      productId: '0x3947',
      serviceUuids: ['180f'],
    },
  },
  null,
  2
);
