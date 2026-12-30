namespace BlueSync.Core.Models;

public enum BatteryStatus
{
    Available,
    Unavailable,
    Unsupported,
    Unknown,
    Stale,
    Charging,
    Discharging,
    FullyCharged
}

public enum ChargingStatus
{
    Charging,
    Discharging,
    Full,
    NotCharging,
    Unknown
}

public sealed class DeviceComponent
{
    public required string ComponentId { get; init; }
    public required string ParentDeviceId { get; init; }
    public required string ComponentName { get; set; }
    public required string ComponentType { get; set; }

    /// <summary>Strictly nullable — never represent missing data as 0%.</summary>
    public int? BatteryPercentage { get; set; }

    public BatteryStatus BatteryStatus { get; set; } = BatteryStatus.Unknown;
    public ChargingStatus ChargingStatus { get; set; } = ChargingStatus.Unknown;
    public string ConnectionStatus { get; set; } = "Unavailable";
    public DateTimeOffset? LastUpdated { get; set; }
    public string BatterySource { get; set; } = "Unavailable";
    public bool IsAvailable { get; set; }
    public bool IsStale { get; set; }
    public string Manufacturer { get; set; } = string.Empty;
    public string Model { get; set; } = string.Empty;
    public string ComponentIdentifier { get; set; } = string.Empty;
    public int LowBatteryThreshold { get; set; } = 20;
    public bool NotificationsEnabled { get; set; } = true;

    public string DisplayValue => BatteryPercentage is int pct
        ? $"{pct}%"
        : BatteryStatus switch
        {
            BatteryStatus.Unsupported => "Unsupported",
            BatteryStatus.Unavailable => "Unavailable",
            _ => "Unknown"
        };
}

public sealed record NativePortEntry(
    string InstanceId,
    string PortCategory,
    string Name,
    string? Manufacturer,
    string? VendorId,
    string? ProductId,
    string Status,
    string? Detail);

public sealed record DesktopSettings(
    bool StartWithWindows,
    bool StartMinimized,
    bool EnableBackgroundMonitoring,
    bool MinimizeToTray,
    bool CloseToTray,
    bool EnableBackgroundNotifications,
    int PollingIntervalSeconds,
    int CriticalBatteryThreshold,
    int StaleAfterMinutes);
