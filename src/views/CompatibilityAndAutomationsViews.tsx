import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Play,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import type {
  AutomationHistoryEntry,
  AutomationRule,
  AutomationTrigger,
  CompatibilityProfile,
  DeviceRecord,
} from '../engine/types';
import {
  SAMPLE_VALID_PROFILE_JSON,
  validateCommunityProfile,
} from '../engine/profileValidator';
import { SectionHeader, ToggleSwitch, formatRelativeTime, supportToneClass } from '../components/shared';

export function CompatibilityView({
  profiles,
  onImportProfile,
}: {
  profiles: CompatibilityProfile[];
  onImportProfile: (profile: CompatibilityProfile) => void;
}) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [jsonInput, setJsonInput] = useState(SAMPLE_VALID_PROFILE_JSON);
  const [validation, setValidation] = useState<{
    valid: boolean;
    errors: string[];
    warnings: string[];
    importedName?: string;
  } | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return profiles.filter((p) => {
      if (statusFilter !== 'All' && p.testingStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        p.manufacturer.toLowerCase().includes(q) ||
        p.model.toLowerCase().includes(q) ||
        p.productFamily.toLowerCase().includes(q) ||
        p.connectionType.toLowerCase().includes(q)
      );
    });
  }, [profiles, query, statusFilter]);

  const handleValidateAndImport = () => {
    const result = validateCommunityProfile(jsonInput);
    if (result.valid && result.profile) {
      onImportProfile(result.profile);
      setValidation({
        valid: true,
        errors: [],
        warnings: result.warnings,
        importedName: `${result.profile.manufacturer} ${result.profile.model}`,
      });
    } else {
      setValidation({
        valid: false,
        errors: result.errors,
        warnings: result.warnings,
      });
    }
  };

  const exportProfiles = () => {
    const blob = new Blob([JSON.stringify(profiles, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bluesync-compatibility-profiles.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Compatibility Centre"
        subtitle="Verified hardware profiles and declarative community profile importer. Profiles never execute arbitrary code."
        actions={
          <button
            type="button"
            onClick={exportProfiles}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export matrix JSON
          </button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search manufacturer or model…"
            aria-label="Search compatibility profiles"
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 accent-ring dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
        <select
          aria-label="Filter by support status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <option value="All">All statuses</option>
          <option value="Fully Supported">Fully Supported</option>
          <option value="Partially Supported">Partially Supported</option>
          <option value="Basic Detection">Basic Detection</option>
          <option value="Experimental">Experimental</option>
          <option value="Unsupported">Unsupported</option>
          <option value="Not Tested">Not Tested</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Model</th>
                <th className="px-4 py-3 font-medium">Connection</th>
                <th className="px-4 py-3 font-medium">Battery</th>
                <th className="px-4 py-3 font-medium">Multi-Comp / Case</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Limitations</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {p.manufacturer} {p.model}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">
                      {p.source} · {p.hardwareRevision}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {p.connectionType}
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {p.batterySupport ? 'Yes' : 'No'}
                  </td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {p.componentBatterySupport ? 'Yes' : 'No'} / {p.chargingCaseSupport ? 'Yes' : 'No'}
                  </td>
                  <td className={`px-4 py-3 font-medium whitespace-nowrap ${supportToneClass(p.testingStatus)}`}>
                    {p.testingStatus}
                  </td>
                  <td className="max-w-xs px-4 py-3 text-slate-500 dark:text-slate-400">
                    {p.knownLimitations}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Declarative community profile validator/importer */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Import declarative community profile
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Strictly validated JSON schema requiring VID/PID or GATT UUID matchers. Rejects scripts, shell commands, or unsafe fields.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setJsonInput(
                  JSON.stringify(
                    {
                      manufacturer: 'Untrusted',
                      model: 'Test',
                      connectionType: 'Bluetooth LE',
                      script: 'powershell -c exit',
                      identityMatchers: { serviceUuids: ['180f'] },
                    },
                    null,
                    2
                  )
                )
              }
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0"
            >
              Load unsafe test
            </button>
            <button
              type="button"
              onClick={handleValidateAndImport}
              className="rounded-lg accent-bg px-3.5 py-2 text-xs font-medium text-white accent-ring whitespace-nowrap shrink-0"
            >
              Validate &amp; import
            </button>
          </div>
        </div>

        <textarea
          aria-label="Community profile JSON"
          rows={11}
          value={jsonInput}
          onChange={(e) => setJsonInput(e.target.value)}
          className="mt-4 w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-900 accent-ring dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
        />

        {validation && (
          <div
            className={`mt-3 rounded-lg border p-3 text-xs ${
              validation.valid
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200'
                : 'border-red-200 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200'
            }`}
          >
            {validation.valid ? (
              <div className="flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                Imported declarative profile for {validation.importedName}.
              </div>
            ) : (
              <div className="space-y-1">
                <div className="flex items-center gap-2 font-semibold">
                  <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Profile rejected by security validator:
                </div>
                <ul className="list-disc pl-6">
                  {validation.errors.map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

export function AutomationsView({
  rules,
  history,
  devices,
  onToggleRule,
  onAddRule,
  onDeleteRule,
  onRunEvaluation,
}: {
  rules: AutomationRule[];
  history: AutomationHistoryEntry[];
  devices: DeviceRecord[];
  onToggleRule: (id: string, enabled: boolean) => void;
  onAddRule: (rule: Omit<AutomationRule, 'id' | 'createdAt'>) => void;
  onDeleteRule: (id: string) => void;
  onRunEvaluation: () => void;
}) {
  const [name, setName] = useState('');
  const [trigger, setTrigger] = useState<AutomationTrigger>('battery_below');
  const [threshold, setThreshold] = useState(25);
  const [targetDeviceId, setTargetDeviceId] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAddRule({
      name: name.trim(),
      enabled: true,
      trigger,
      thresholdPercentage:
        trigger === 'battery_below' || trigger === 'battery_critical' ? threshold : undefined,
      targetDeviceId: targetDeviceId || undefined,
      actionDescription:
        trigger === 'battery_below'
          ? `Notify when component battery drops to or below ${threshold}%`
          : trigger === 'battery_critical'
            ? `Escalate alert when component battery hits ${threshold}%`
            : trigger === 'quiet_hours'
              ? 'Suppress non-critical notifications during configured quiet hours'
              : `Log ${trigger.replace('_', ' ')} event to BlueSync timeline`,
    });
    setName('');
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Automations"
        subtitle="Transparent, user-defined notification and organization rules. BlueSync never modifies Windows system settings silently."
        actions={
          <button
            type="button"
            onClick={onRunEvaluation}
            className="inline-flex items-center gap-1.5 rounded-lg accent-bg px-3.5 py-2 text-xs font-medium text-white accent-ring whitespace-nowrap shrink-0"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            Evaluate rules now
          </button>
        }
      />

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-12 md:items-end dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="md:col-span-4">
          <label htmlFor="rule-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Rule name
          </label>
          <input
            id="rule-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Warn before gaming night"
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 accent-ring dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
        <div className="md:col-span-3">
          <label htmlFor="rule-trigger" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Trigger
          </label>
          <select
            id="rule-trigger"
            value={trigger}
            onChange={(e) => setTrigger(e.target.value as AutomationTrigger)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="battery_below">Battery below threshold</option>
            <option value="battery_critical">Critical battery</option>
            <option value="device_disconnected">Device disconnected</option>
            <option value="stale_reading">Stale reading</option>
            <option value="quiet_hours">Quiet hours</option>
          </select>
        </div>
        <div className="md:col-span-3">
          <label htmlFor="rule-device" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
            Scope
          </label>
          <select
            id="rule-device"
            value={targetDeviceId}
            onChange={(e) => setTargetDeviceId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="">All devices</option>
            {devices.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>
        <div className="flex items-end gap-2 md:col-span-2">
          {(trigger === 'battery_below' || trigger === 'battery_critical') && (
            <input
              type="number"
              min={5}
              max={80}
              aria-label="Battery threshold percentage"
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-2 font-mono text-xs tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          )}
          <button
            type="submit"
            className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg accent-bg px-3 py-2 text-xs font-medium text-white accent-ring whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white px-5 py-2 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {rules.map((rule) => (
            <div key={rule.id} className="flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <ToggleSwitch
                  id={`rule-toggle-${rule.id}`}
                  checked={rule.enabled}
                  onChange={(next) => onToggleRule(rule.id, next)}
                  label={rule.name}
                  description={rule.actionDescription}
                />
              </div>
              <button
                type="button"
                aria-label={`Delete rule ${rule.name}`}
                onClick={() => onDeleteRule(rule.id)}
                className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Execution history
          </h2>
          {history.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              Click "Evaluate rules now" to run a transparent pass over all connected devices.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {history.slice(0, 10).map((h) => (
                <div key={h.id} className="py-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-slate-900 dark:text-slate-100">{h.ruleName}</span>
                    <span className="tabular-nums text-slate-500 dark:text-slate-400">{formatRelativeTime(h.timestamp)}</span>
                  </div>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-400">{h.outcome}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
