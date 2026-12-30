using System.Management;
using System.Text.RegularExpressions;
using BlueSync.Core.Models;
using Windows.Devices.Enumeration;

namespace BlueSync.Desktop.Services;

public sealed record LaptopPowerInfo(int? Percentage, bool IsCharging, string Status);

public sealed class WindowsPortMonitorService : IDisposable
{
    private readonly List<DeviceWatcher> _watchers = [];
    public event EventHandler<string>? TopologyChanged;

    private static readonly Regex VidPidRegex =
        new(@"VID_([0-9A-F]{4})&PID_([0-9A-F]{4})", RegexOptions.IgnoreCase | RegexOptions.Compiled);

    public IReadOnlyList<NativePortEntry> SnapshotAllConnections()
    {
        var results = new List<NativePortEntry>();

        QueryWmi(
            "SELECT DeviceID, Name, Manufacturer, Status, PNPClass FROM Win32_PnPEntity WHERE Status = 'OK'",
            obj =>
            {
                var pnpClass = obj["PNPClass"]?.ToString() ?? string.Empty;
                var category = ClassifyPnpClass(pnpClass);
                if (category is null) return;

                var id = obj["DeviceID"]?.ToString() ?? Guid.NewGuid().ToString();
                var (vid, pid) = ParseVidPid(id);
                results.Add(new NativePortEntry(
                    InstanceId: id,
                    PortCategory: category,
                    Name: obj["Name"]?.ToString() ?? "Connected Hardware",
                    Manufacturer: obj["Manufacturer"]?.ToString(),
                    VendorId: vid,
                    ProductId: pid,
                    Status: obj["Status"]?.ToString() ?? "OK",
                    Detail: pnpClass));
            });

        QueryWmi(
            "SELECT DeviceID, Name, Description, ProviderType FROM Win32_SerialPort",
            obj =>
            {
                results.Add(new NativePortEntry(
                    InstanceId: obj["DeviceID"]?.ToString() ?? "COM?",
                    PortCategory: "Serial / COM",
                    Name: obj["Name"]?.ToString() ?? "Serial Port",
                    Manufacturer: null,
                    VendorId: null,
                    ProductId: null,
                    Status: "Available",
                    Detail: obj["ProviderType"]?.ToString() ?? obj["Description"]?.ToString()));
            });

        QueryWmi(
            "SELECT GUID, Name, Manufacturer, NetConnectionStatus, Speed FROM Win32_NetworkAdapter WHERE PhysicalAdapter = TRUE",
            obj =>
            {
                var state = obj["NetConnectionStatus"] is ushort code ? code : (ushort)0;
                var speedBps = obj["Speed"] is ulong s ? s : 0UL;
                var mbps = speedBps > 0 ? $"{speedBps / 1_000_000} Mbps" : "Disconnected";
                results.Add(new NativePortEntry(
                    InstanceId: obj["GUID"]?.ToString() ?? Guid.NewGuid().ToString(),
                    PortCategory: "Network / Ethernet",
                    Name: obj["Name"]?.ToString() ?? "Network Adapter",
                    Manufacturer: obj["Manufacturer"]?.ToString(),
                    VendorId: null,
                    ProductId: null,
                    Status: state == 2 ? "Connected" : "Idle",
                    Detail: mbps));
            });

        return results
            .GroupBy(r => r.InstanceId)
            .Select(g => g.First())
            .OrderBy(r => r.PortCategory)
            .ThenBy(r => r.Name)
            .ToList();
    }

    public LaptopPowerInfo ReadLaptopBattery()
    {
        LaptopPowerInfo info = new(null, false, "Unavailable");
        QueryWmi(
            "SELECT EstimatedChargeRemaining, BatteryStatus FROM Win32_Battery",
            obj =>
            {
                int? pct = obj["EstimatedChargeRemaining"] is ushort rem ? Math.Clamp((int)rem, 0, 100) : null;
                var statusCode = obj["BatteryStatus"] is ushort code ? code : (ushort)0;
                var charging = statusCode is 2 or 6 or 7 or 8 or 9;
                info = new LaptopPowerInfo(pct, charging, charging ? "Charging" : "On Battery");
            });
        return info;
    }

    public void StartHotPlugWatchers()
    {
        if (_watchers.Count > 0) return;
        try
        {
            var selectors = new[]
            {
                ("USB Device", "System.Devices.InterfaceClassGuid:=\"{A5DCBF10-6530-11D2-901F-00C04FB951ED}\""),
                ("Audio Endpoint", DeviceInformation.GetAqsFilterFromDeviceClass(DeviceClass.AudioRender)),
                ("Bluetooth LE", "System.Devices.Aep.ProtocolId:=\"{BB7BB05E-5972-42B5-94FC-76EAA7084D49}\""),
            };

            foreach (var (label, aqs) in selectors)
            {
                var watcher = DeviceInformation.CreateWatcher(aqs);
                watcher.Added += (_, d) => TopologyChanged?.Invoke(this, $"{label} connected: {d.Name}");
                watcher.Removed += (_, _) => TopologyChanged?.Invoke(this, $"{label} disconnected");
                watcher.Start();
                _watchers.Add(watcher);
            }
        }
        catch
        {
            // Continue gracefully with WMI snapshots if WinRT watcher is unavailable.
        }
    }

    private static string? ClassifyPnpClass(string pnpClass) => pnpClass switch
    {
        "USB" or "USBDevice" or "HIDClass" => "USB / HID",
        "Bluetooth" => "Bluetooth Radio",
        "AudioEndpoint" or "MEDIA" => "Audio",
        "Monitor" => "Display / HDMI",
        "Ports" => "Serial / COM",
        _ => null
    };

    private static (string? Vid, string? Pid) ParseVidPid(string deviceId)
    {
        var match = VidPidRegex.Match(deviceId);
        return match.Success
            ? ($"0x{match.Groups[1].Value}", $"0x{match.Groups[2].Value}")
            : (null, null);
    }

    private static void QueryWmi(string wql, Action<ManagementObject> handle)
    {
        try
        {
            using var searcher = new ManagementObjectSearcher(wql);
            using var collection = searcher.Get();
            foreach (ManagementBaseObject item in collection)
            {
                if (item is ManagementObject mo)
                {
                    using (mo) handle(mo);
                }
            }
        }
        catch
        {
            // Gracefully skip restricted or missing WMI classes.
        }
    }

    public void Dispose()
    {
        foreach (var w in _watchers)
        {
            try
            {
                if (w.Status is DeviceWatcherStatus.Started or DeviceWatcherStatus.EnumerationCompleted)
                {
                    w.Stop();
                }
            }
            catch
            {
                // Ignore disposal exceptions during shutdown.
            }
        }
        _watchers.Clear();
    }
}
