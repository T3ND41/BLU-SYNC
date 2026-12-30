using BlueSync.Core.Models;

namespace BlueSync.Core.Services;

public sealed record BatteryAlert(
    string DeviceId,
    string DeviceName,
    string ComponentId,
    string ComponentName,
    string Severity,
    int Percentage,
    int Threshold,
    string Message);

public sealed class BatteryEngine
{
    public static int? SanitizePercentage(int? raw)
        => raw is >= 0 and <= 100 ? raw : null;

    public static bool IsStale(DeviceComponent component, DateTimeOffset now, TimeSpan staleAfter)
    {
        if (!component.IsAvailable || component.BatteryPercentage is null) return false;
        if (component.LastUpdated is null) return true;
        return (now - component.LastUpdated.Value) > staleAfter;
    }

    public static IReadOnlyList<BatteryAlert> EvaluateAlerts(
        string deviceId,
        string deviceName,
        bool isConnected,
        IEnumerable<DeviceComponent> components,
        int criticalThreshold = 15)
    {
        var alerts = new List<BatteryAlert>();
        if (!isConnected) return alerts;

        foreach (var comp in components)
        {
            if (!comp.NotificationsEnabled || !comp.IsAvailable) continue;
            var pct = SanitizePercentage(comp.BatteryPercentage);
            if (pct is null) continue;
            if (comp.ChargingStatus is ChargingStatus.Charging or ChargingStatus.Full) continue;

            if (pct.Value <= criticalThreshold)
            {
                alerts.Add(new BatteryAlert(
                    deviceId, deviceName, comp.ComponentId, comp.ComponentName,
                    "Critical Battery", pct.Value, criticalThreshold,
                    $"{deviceName} · {comp.ComponentName} is critically low at {pct.Value}%."));
            }
            else if (pct.Value < comp.LowBatteryThreshold)
            {
                alerts.Add(new BatteryAlert(
                    deviceId, deviceName, comp.ComponentId, comp.ComponentName,
                    "Low Battery", pct.Value, comp.LowBatteryThreshold,
                    $"{deviceName} · {comp.ComponentName} is at {pct.Value}% (below {comp.LowBatteryThreshold}%)."));
            }
        }
        return alerts;
    }
}
