using Windows.Devices.Bluetooth;
using Windows.Devices.Bluetooth.GenericAttributeProfile;
using Windows.Devices.Enumeration;
using Windows.Devices.Radios;
using Windows.Storage.Streams;

namespace BlueSync.Desktop.Services;

public sealed record BluetoothDeviceSnapshot(
    string Id,
    string Name,
    bool IsConnected,
    int? BatteryPercentage,
    string BatteryStatus,
    string ConnectionType);

public sealed class WindowsBluetoothService
{
    private static readonly Guid BatteryServiceUuid = new("0000180f-0000-1000-8000-00805f9b34fb");
    private static readonly Guid BatteryLevelCharUuid = new("00002a19-0000-1000-8000-00805f9b34fb");

    private const string PnpBluetoothBatteryProperty = "{104EA319-6EE2-4701-BD47-8DDBF425BBE5} 2";
    private const string ContainerIdProperty = "System.Devices.ContainerId";

    public async Task<string> GetRadioStateAsync()
    {
        try
        {
            var radios = await Radio.GetRadiosAsync();
            var bt = radios.FirstOrDefault(r => r.Kind == RadioKind.Bluetooth);
            return bt?.State.ToString() ?? "Unavailable";
        }
        catch
        {
            return "Unavailable";
        }
    }

    public async Task<string> SetRadioStateAsync(bool enable)
    {
        try
        {
            var access = await Radio.RequestAccessAsync();
            if (access != RadioAccessStatus.Allowed)
                return await GetRadioStateAsync();

            var radios = await Radio.GetRadiosAsync();
            var bt = radios.FirstOrDefault(r => r.Kind == RadioKind.Bluetooth);
            if (bt is null) return "Unavailable";

            var result = await bt.SetStateAsync(enable ? RadioState.On : RadioState.Off);
            return result == RadioAccessStatus.Allowed
                ? (enable ? "On" : "Off")
                : bt.State.ToString();
        }
        catch
        {
            return await GetRadioStateAsync();
        }
    }

    public async Task<IReadOnlyList<BluetoothDeviceSnapshot>> ScanPairedDevicesAsync(CancellationToken ct)
    {
        var results = new List<BluetoothDeviceSnapshot>();
        var (byContainer, byName) = await ReadWindowsBluetoothBatteryMapAsync();
        var additionalProps = new[] { ContainerIdProperty, PnpBluetoothBatteryProperty };

        try
        {
            var bleSelector = BluetoothLEDevice.GetDeviceSelectorFromPairingState(true);
            var bleInfos = await DeviceInformation.FindAllAsync(bleSelector, additionalProps);
            foreach (var info in bleInfos)
            {
                ct.ThrowIfCancellationRequested();
                bool connected = false;
                int? battery = ExtractBatteryByte(info.Properties);
                string status = battery is not null ? "Available" : "Unsupported";

                try
                {
                    using var ble = await BluetoothLEDevice.FromIdAsync(info.Id);
                    if (ble is not null)
                    {
                        connected = ble.ConnectionStatus == BluetoothConnectionStatus.Connected;
                        if (connected)
                        {
                            var gattBattery = await ReadGattBatteryAsync(ble);
                            if (gattBattery is not null)
                            {
                                battery = gattBattery;
                                status = "Available";
                            }
                            else
                            {
                                battery ??= LookupBattery(info, byContainer, byName);
                                status = battery is not null ? "Available" : "Unsupported";
                            }
                        }
                        else if (battery is null)
                        {
                            battery = LookupBattery(info, byContainer, byName);
                            status = battery is not null ? "Available" : "Unavailable";
                        }
                    }
                }
                catch
                {
                    battery ??= LookupBattery(info, byContainer, byName);
                    status = battery is not null ? "Available" : "Unavailable";
                }

                results.Add(new BluetoothDeviceSnapshot(
                    info.Id,
                    string.IsNullOrWhiteSpace(info.Name) ? "Bluetooth LE Device" : info.Name,
                    connected,
                    battery,
                    status,
                    "Bluetooth LE"));
            }
        }
        catch
        {
            // Adapter unavailable or denied.
        }

        try
        {
            var classicSelector = BluetoothDevice.GetDeviceSelectorFromPairingState(true);
            var classicInfos = await DeviceInformation.FindAllAsync(classicSelector, additionalProps);
            foreach (var info in classicInfos)
            {
                ct.ThrowIfCancellationRequested();
                bool connected = false;
                try
                {
                    using var classic = await BluetoothDevice.FromIdAsync(info.Id);
                    connected = classic?.ConnectionStatus == BluetoothConnectionStatus.Connected;
                }
                catch
                {
                    // Ignore inaccessible paired records.
                }

                // Read real Windows HFP / Classic battery reported by OS (DEVPKEY_Bluetooth_Battery).
                int? battery = ExtractBatteryByte(info.Properties)
                               ?? LookupBattery(info, byContainer, byName);
                string status = battery is not null
                    ? "Available"
                    : connected
                        ? "Unsupported"
                        : "Unavailable";

                results.Add(new BluetoothDeviceSnapshot(
                    info.Id,
                    string.IsNullOrWhiteSpace(info.Name) ? "Bluetooth Device" : info.Name,
                    connected,
                    battery,
                    status,
                    "Bluetooth Classic"));
            }
        }
        catch
        {
            // Adapter unavailable.
        }

        return results;
    }

    private static async Task<(Dictionary<string, int> ByContainer, Dictionary<string, int> ByName)>
        ReadWindowsBluetoothBatteryMapAsync()
    {
        var byContainer = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        var byName = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);

        try
        {
            var props = new[] { ContainerIdProperty, PnpBluetoothBatteryProperty };
            var aqs = "System.Devices.Present:=System.StructuredQueryType.Boolean#True";
            var pnpDevices = await DeviceInformation.FindAllAsync(aqs, props, DeviceInformationKind.Device);

            foreach (var dev in pnpDevices)
            {
                var pct = ExtractBatteryByte(dev.Properties);
                if (pct is null) continue;

                if (dev.Properties.TryGetValue(ContainerIdProperty, out var containerObj) &&
                    containerObj is not null)
                {
                    var cid = containerObj.ToString();
                    if (!string.IsNullOrWhiteSpace(cid))
                        byContainer[cid] = pct.Value;
                }

                if (!string.IsNullOrWhiteSpace(dev.Name))
                    byName[dev.Name.Trim()] = pct.Value;
            }
        }
        catch
        {
            // Gracefully skip if PnP property enumeration is unavailable.
        }

        return (byContainer, byName);
    }

    private static int? LookupBattery(
        DeviceInformation info,
        Dictionary<string, int> byContainer,
        Dictionary<string, int> byName)
    {
        if (info.Properties.TryGetValue(ContainerIdProperty, out var containerObj) &&
            containerObj is not null)
        {
            var cid = containerObj.ToString();
            if (!string.IsNullOrWhiteSpace(cid) && byContainer.TryGetValue(cid, out var pct))
                return pct;
        }

        if (!string.IsNullOrWhiteSpace(info.Name))
        {
            var trimmed = info.Name.Trim();
            if (byName.TryGetValue(trimmed, out var pct))
                return pct;

            // Match headset sub-endpoints like "AirPods Pro Hands-Free AG Audio"
            foreach (var kvp in byName)
            {
                if (kvp.Key.Contains(trimmed, StringComparison.OrdinalIgnoreCase) ||
                    trimmed.Contains(kvp.Key, StringComparison.OrdinalIgnoreCase))
                {
                    return kvp.Value;
                }
            }
        }

        return null;
    }

    private static int? ExtractBatteryByte(IReadOnlyDictionary<string, object> props)
    {
        if (!props.TryGetValue(PnpBluetoothBatteryProperty, out var raw) || raw is null)
            return null;

        int? value = raw switch
        {
            byte b => b,
            ushort u => u,
            short s => s,
            int i => i,
            uint ui => (int)ui,
            _ => int.TryParse(raw.ToString(), out var parsed) ? parsed : null
        };

        return value is >= 0 and <= 100 ? value : null;
    }

    private static async Task<int?> ReadGattBatteryAsync(BluetoothLEDevice ble)
    {
        var servicesResult = await ble.GetGattServicesForUuidAsync(
            BatteryServiceUuid, BluetoothCacheMode.Uncached);
        if (servicesResult.Status != GattCommunicationStatus.Success || servicesResult.Services.Count == 0)
            return null;

        using var service = servicesResult.Services[0];
        var charsResult = await service.GetCharacteristicsForUuidAsync(
            BatteryLevelCharUuid, BluetoothCacheMode.Uncached);
        if (charsResult.Status != GattCommunicationStatus.Success || charsResult.Characteristics.Count == 0)
            return null;

        var readResult = await charsResult.Characteristics[0].ReadValueAsync(BluetoothCacheMode.Uncached);
        if (readResult.Status != GattCommunicationStatus.Success)
            return null;

        using var reader = DataReader.FromBuffer(readResult.Value);
        if (reader.UnconsumedBufferLength == 0) return null;
        int pct = reader.ReadByte();
        return pct is >= 0 and <= 100 ? pct : null;
    }
}
