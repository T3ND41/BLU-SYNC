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

    public async Task<IReadOnlyList<BluetoothDeviceSnapshot>> ScanPairedDevicesAsync(CancellationToken ct)
    {
        var results = new List<BluetoothDeviceSnapshot>();

        try
        {
            var bleSelector = BluetoothLEDevice.GetDeviceSelectorFromPairingState(true);
            var bleInfos = await DeviceInformation.FindAllAsync(bleSelector);
            foreach (var info in bleInfos)
            {
                ct.ThrowIfCancellationRequested();
                bool connected = false;
                int? battery = null;
                string status = "Unsupported";

                try
                {
                    using var ble = await BluetoothLEDevice.FromIdAsync(info.Id);
                    if (ble is not null)
                    {
                        connected = ble.ConnectionStatus == BluetoothConnectionStatus.Connected;
                        if (connected)
                        {
                            battery = await ReadGattBatteryAsync(ble);
                            status = battery is not null ? "Available" : "Unsupported";
                        }
                        else
                        {
                            status = "Unavailable";
                        }
                    }
                }
                catch
                {
                    status = "Unavailable";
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
            var classicInfos = await DeviceInformation.FindAllAsync(classicSelector);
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

                results.Add(new BluetoothDeviceSnapshot(
                    info.Id,
                    string.IsNullOrWhiteSpace(info.Name) ? "Bluetooth Device" : info.Name,
                    connected,
                    null,
                    "Unsupported",
                    "Bluetooth Classic"));
            }
        }
        catch
        {
            // Adapter unavailable.
        }

        return results;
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
