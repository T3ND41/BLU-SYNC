import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronRight,
  FolderPlus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  DeviceCategory,
  DeviceGroup,
  DeviceRecord,
} from '../engine/types';
import { filterAndSortDevices } from '../engine/batteryEngine';
import {
  CategoryIcon,
  ComponentBatteryRow,
  ConnectionMethodLabel,
  SectionHeader,
  formatRelativeTime,
  supportToneClass,
} from '../components/shared';

interface DevicesViewProps {
  devices: DeviceRecord[];
  groups: DeviceGroup[];
  settings: AppSettings;
  globalQuery: string;
  onSelectDevice: (id: string) => void;
  onToggleFavourite: (id: string) => void;
  onCreateGroup: (name: string, description: string) => void;
}

const CATEGORIES: ('All' | DeviceCategory)[] = [
  'All',
  'Earbuds',
  'Headphones',
  'Controller',
  'Mouse',
  'Keyboard',
  'Speaker',
  'Smartwatch',
  'Tracker',
  'Sensor',
];

export function DevicesView({
  devices,
  groups,
  settings,
  globalQuery,
  onSelectDevice,
  onToggleFavourite,
  onCreateGroup,
}: DevicesViewProps) {
  const [localQuery, setLocalQuery] = useState('');
  const [category, setCategory] = useState<'All' | DeviceCategory>('All');
  const [connection, setConnection] = useState<'All' | 'Connected' | 'Disconnected'>('All');
  const [groupId, setGroupId] = useState<string>('All');
  const [favouritesOnly, setFavouritesOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'connected' | 'name' | 'lowestBattery' | 'recent'>('connected');
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');

  const effectiveQuery = localQuery || globalQuery;

  const activeGroup = groups.find((g) => g.id === groupId);

  const filtered = useMemo(
    () =>
      filterAndSortDevices(
        devices,
        effectiveQuery,
        {
          category,
          connection,
          favouritesOnly,
          groupId,
          smartGroupCategory: activeGroup?.isSmart ? activeGroup.ruleCategory : undefined,
        },
        sortBy
      ),
    [devices, effectiveQuery, category, connection, favouritesOnly, groupId, activeGroup, sortBy]
  );

  const handleAddGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;
    onCreateGroup(groupName.trim(), groupDesc.trim() || 'Custom device group');
    setGroupName('');
    setGroupDesc('');
    setShowNewGroup(false);
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="My Devices"
        subtitle="Manage paired peripherals, favourites, device groups, and component battery profiles."
        actions={
          <button
            type="button"
            onClick={() => setShowNewGroup((v) => !v)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 accent-ring dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
            New group
          </button>
        }
      />

      {showNewGroup && (
        <form
          onSubmit={handleAddGroup}
          className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-end dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex-1">
            <label htmlFor="new-group-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Group name
            </label>
            <input
              id="new-group-name"
              type="text"
              required
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="e.g. Audio Editing Desk"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 accent-ring dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div className="flex-1">
            <label htmlFor="new-group-desc" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Description
            </label>
            <input
              id="new-group-desc"
              type="text"
              value={groupDesc}
              onChange={(e) => setGroupDesc(e.target.value)}
              placeholder="Optional note"
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 accent-ring dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="rounded-lg accent-bg px-4 py-2 text-xs font-medium text-white accent-ring"
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => setShowNewGroup(false)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Filter toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800 dark:bg-slate-900">
        <div className="relative flex-1 max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={localQuery}
            onChange={(e) => setLocalQuery(e.target.value)}
            placeholder="Filter by name, model, or component…"
            aria-label="Filter devices"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 accent-ring dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value as 'All' | DeviceCategory)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 accent-ring dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c === 'All' ? 'All categories' : c}</option>
            ))}
          </select>

          <select
            aria-label="Filter by connection state"
            value={connection}
            onChange={(e) => setConnection(e.target.value as 'All' | 'Connected' | 'Disconnected')}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 accent-ring dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="All">All states</option>
            <option value="Connected">Connected</option>
            <option value="Disconnected">Disconnected</option>
          </select>

          <select
            aria-label="Filter by group"
            value={groupId}
            onChange={(e) => setGroupId(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 accent-ring dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="All">All groups</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>{g.name}{g.isSmart ? ' (Smart)' : ''}</option>
            ))}
          </select>

          <select
            aria-label="Sort devices"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 accent-ring dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <option value="connected">Connected first</option>
            <option value="lowestBattery">Lowest battery</option>
            <option value="recent">Most recent</option>
            <option value="name">Name (A–Z)</option>
          </select>

          <button
            type="button"
            onClick={() => setFavouritesOnly((v) => !v)}
            aria-pressed={favouritesOnly}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              favouritesOnly
                ? 'accent-border accent-soft accent-text'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200'
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${favouritesOnly ? 'fill-current' : ''}`} aria-hidden="true" />
            Favourites
          </button>
        </div>
      </div>

      {/* Results table / cards */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No devices match your current filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setLocalQuery('');
              setCategory('All');
              setConnection('All');
              setGroupId('All');
              setFavouritesOnly(false);
            }}
            className="mt-3 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filtered.map((device) => (
            <div
              key={device.id}
              className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onSelectDevice(device.id)}
                  className="flex min-w-0 flex-1 items-start gap-3 text-left accent-ring rounded-lg"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <CategoryIcon category={device.category} className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {device.customLabel || device.name}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {device.manufacturer} · {device.model}
                    </div>
                    <div className="mt-1">
                      <ConnectionMethodLabel type={device.connectionType} state={device.connectionState} />
                    </div>
                  </div>
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`${device.isFavourite ? 'Remove' : 'Add'} ${device.name} ${device.isFavourite ? 'from' : 'to'} favourites`}
                    onClick={() => onToggleFavourite(device.id)}
                    className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-amber-500 dark:hover:bg-slate-800"
                  >
                    <Star className={`h-4 w-4 ${device.isFavourite ? 'fill-amber-400 text-amber-400' : ''}`} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Open profile for ${device.name}`}
                    onClick={() => onSelectDevice(device.id)}
                    className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-3 divide-y divide-slate-100 border-t border-slate-100 pt-2 dark:divide-slate-800/70 dark:border-slate-800">
                {device.components.map((comp) => (
                  <ComponentBatteryRow
                    key={comp.componentId}
                    component={comp}
                    parentConnected={device.connectionState === 'Connected'}
                    criticalThreshold={settings.startup.criticalBatteryThreshold}
                    staleAfterMinutes={settings.startup.staleAfterMinutes}
                  />
                ))}
              </div>

              <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <span className={supportToneClass(device.supportStatus)}>
                  {device.supportStatus}
                </span>
                <span className="tabular-nums">Seen {formatRelativeTime(device.lastDetectedAt)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface DeviceProfileDrawerProps {
  device: DeviceRecord;
  groups: DeviceGroup[];
  settings: AppSettings;
  onClose: () => void;
  onRename: (id: string, customLabel: string) => void;
  onToggleFavourite: (id: string) => void;
  onToggleGroup: (deviceId: string, groupId: string) => void;
  onUpdateComponentThreshold: (deviceId: string, componentId: string, threshold: number, enabled: boolean) => void;
  onToggleConnection: (deviceId: string) => void;
  onRemoveDevice: (deviceId: string) => void;
}

export function DeviceProfileDrawer({
  device,
  groups,
  settings,
  onClose,
  onRename,
  onToggleFavourite,
  onToggleGroup,
  onUpdateComponentThreshold,
  onToggleConnection,
  onRemoveDevice,
}: DeviceProfileDrawerProps) {
  const [labelInput, setLabelInput] = useState(device.customLabel || device.name);

  useEffect(() => {
    setLabelInput(device.customLabel || device.name);
  }, [device.id, device.customLabel, device.name]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onRename(device.id, labelInput.trim());
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Device profile for ${device.name}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel-strong flex h-full w-full max-w-xl flex-col overflow-y-auto border-l">
        <div className="glass-topbar sticky top-0 z-10 flex items-center justify-between px-6 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <CategoryIcon category={device.category} className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-semibold text-slate-900 dark:text-slate-100">
                {device.customLabel || device.name}
              </h2>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {device.manufacturer} · {device.model}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close device profile"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-6 p-6">
          {/* Quick actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleConnection(device.id)}
              className="rounded-lg accent-bg px-3.5 py-2 text-xs font-medium text-white accent-ring"
            >
              {device.connectionState === 'Connected' ? 'Simulate disconnect' : 'Simulate reconnect'}
            </button>
            <button
              type="button"
              onClick={() => onToggleFavourite(device.id)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900"
            >
              <Star className={`h-3.5 w-3.5 ${device.isFavourite ? 'fill-amber-400 text-amber-400' : ''}`} />
              {device.isFavourite ? 'Pinned to tray' : 'Pin to tray'}
            </button>
            <button
              type="button"
              onClick={() => {
                onRemoveDevice(device.id);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Forget locally
            </button>
          </div>

          {/* Local rename */}
          <form onSubmit={handleRenameSubmit} className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <label htmlFor="rename-device" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Custom local label
            </label>
            <div className="flex gap-2">
              <input
                id="rename-device"
                type="text"
                value={labelInput}
                onChange={(e) => setLabelInput(e.target.value)}
                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 accent-ring dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                Save label
              </button>
            </div>
          </form>

          {/* Components & per-component thresholds */}
          <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Independent battery components ({device.components.length})
            </h3>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {device.components.map((comp) => (
                <div key={comp.componentId} className="py-3">
                  <ComponentBatteryRow
                    component={comp}
                    parentConnected={device.connectionState === 'Connected'}
                    criticalThreshold={settings.startup.criticalBatteryThreshold}
                    staleAfterMinutes={settings.startup.staleAfterMinutes}
                    showSource
                  />
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400">
                      <input
                        type="checkbox"
                        checked={comp.notificationsEnabled}
                        onChange={(e) =>
                          onUpdateComponentThreshold(
                            device.id,
                            comp.componentId,
                            comp.lowBatteryThreshold,
                            e.target.checked
                          )
                        }
                        className="rounded border-slate-300"
                      />
                      Low-battery alert
                    </label>
                    <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400">
                      Threshold:
                      <input
                        type="range"
                        min={5}
                        max={40}
                        step={5}
                        value={comp.lowBatteryThreshold}
                        onChange={(e) =>
                          onUpdateComponentThreshold(
                            device.id,
                            comp.componentId,
                            Number(e.target.value),
                            comp.notificationsEnabled
                          )
                        }
                        className="w-24 accent-blue-600"
                      />
                      <span className="w-8 font-mono tabular-nums text-slate-900 dark:text-slate-100">
                        {comp.lowBatteryThreshold}%
                      </span>
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Device metadata */}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-slate-200 pt-4 text-xs dark:border-slate-800">
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Connection type</dt>
              <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">{device.connectionType}</dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Support status</dt>
              <dd className={`mt-0.5 font-medium ${supportToneClass(device.supportStatus)}`}>{device.supportStatus}</dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Hardware ID</dt>
              <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">{device.bluetoothId}</dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Integration provider</dt>
              <dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">{device.integrationProvider}</dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Firmware</dt>
              <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">{device.capabilities.firmwareVersion || 'Unknown'}</dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Last detected</dt>
              <dd className="mt-0.5 tabular-nums text-slate-900 dark:text-slate-100">{formatRelativeTime(device.lastDetectedAt)}</dd>
            </div>
          </dl>

          {/* Groups */}
          <div className="space-y-2 border-t border-slate-200 pt-4 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Device groups
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Grouping organizes independent devices visually without merging their physical batteries.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {groups.filter((g) => !g.isSmart).map((grp) => {
                const active = device.groupIds.includes(grp.id);
                return (
                  <button
                    key={grp.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onToggleGroup(device.id, grp.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'accent-border accent-soft accent-text'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {grp.name}
                  </button>
                );
              })}
            </div>
          </div>

          {device.capabilities.unsupportedReason && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
              {device.capabilities.unsupportedReason}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
