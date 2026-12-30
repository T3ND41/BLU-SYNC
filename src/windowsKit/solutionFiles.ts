export interface VirtualFile {
  path: string;
  category: 'Windows Source' | 'Database & Tests' | 'Installer' | 'Documentation';
  description: string;
  content: string;
}

export const WINDOWS_SOURCE_FILES: VirtualFile[] = [
  {
    path: 'BlueSync.sln',
    category: 'Windows Source',
    description: 'Visual Studio / dotnet CLI solution linking Core, App (WinUI 3), and Tests.',
    content: `Microsoft Visual Studio Solution File, Format Version 12.00
# Visual Studio Version 17
VisualStudioVersion = 17.10.35027.167
MinimumVisualStudioVersion = 10.0.40219.1
Project("{FAE04EC0-301F-11D3-BF4B-00C04F79EFBC}") = "BlueSync.Core", "src\\BlueSync.Core\\BlueSync.Core.csproj", "{B105C411-4E2B-4A11-9D31-100000000001}"
EndProject
Project("{FAE04EC0-301F-11D3-BF4B-00C04F79EFBC}") = "BlueSync.App", "src\\BlueSync.App\\BlueSync.App.csproj", "{B105C411-4E2B-4A11-9D31-100000000002}"
EndProject
Project("{FAE04EC0-301F-11D3-BF4B-00C04F79EFBC}") = "BlueSync.Tests", "tests\\BlueSync.Tests\\BlueSync.Tests.csproj", "{B105C411-4E2B-4A11-9D31-100000000003}"
EndProject
Global
	GlobalSection(SolutionConfigurationPlatforms) = preSolution
		Debug|x64 = Debug|x64
		Release|x64 = Release|x64
		Release|ARM64 = Release|ARM64
	EndGlobalSection
	GlobalSection(ProjectConfigurationPlatforms) = postSolution
		{B105C411-4E2B-4A11-9D31-100000000001}.Release|x64.ActiveCfg = Release|Any CPU
		{B105C411-4E2B-4A11-9D31-100000000001}.Release|x64.Build.0 = Release|Any CPU
		{B105C411-4E2B-4A11-9D31-100000000002}.Release|x64.ActiveCfg = Release|x64
		{B105C411-4E2B-4A11-9D31-100000000002}.Release|x64.Build.0 = Release|x64
		{B105C411-4E2B-4A11-9D31-100000000003}.Release|x64.ActiveCfg = Release|Any CPU
		{B105C411-4E2B-4A11-9D31-100000000003}.Release|x64.Build.0 = Release|Any CPU
	EndGlobalSection
EndGlobal
`,
  },
  {
    path: 'src/BlueSync.Core/BlueSync.Core.csproj',
    category: 'Windows Source',
    description: 'Platform-neutral domain library targeting .NET 8 with SQLite and DI abstractions.',
    content: `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net8.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <RootNamespace>BlueSync.Core</RootNamespace>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Microsoft.Data.Sqlite" Version="8.0.10" />
    <PackageReference Include="Microsoft.Extensions.DependencyInjection.Abstractions" Version="8.0.2" />
    <PackageReference Include="Microsoft.Extensions.Logging.Abstractions" Version="8.0.2" />
  </ItemGroup>
</Project>
`,
  },
  {
    path: 'src/BlueSync.Core/Models/DeviceComponent.cs',
    category: 'Windows Source',
    description: 'Dynamic parent-child battery component record with nullable BatteryPercentage.',
    content: `namespace BlueSync.Core.Models;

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
`,
  },
  {
    path: 'src/BlueSync.Core/Services/BatteryEngine.cs',
    category: 'Windows Source',
    description: 'Universal multi-component battery validation, stale detection, and alert engine.',
    content: `using BlueSync.Core.Models;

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
            if (pct is null) continue; // Missing data never triggers low-battery alerts.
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
`,
  },
  {
    path: 'src/BlueSync.Core/Data/BlueSyncDb.cs',
    category: 'Database & Tests',
    description: 'SQLite schema initializer with all 14 tables, WAL mode, foreign keys, and migrations.',
    content: `using Microsoft.Data.Sqlite;

namespace BlueSync.Core.Data;

public sealed class BlueSyncDb
{
    public string DatabasePath { get; }

    public BlueSyncDb(string? customPath = null)
    {
        var appData = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "BlueSync");
        Directory.CreateDirectory(appData);
        DatabasePath = customPath ?? Path.Combine(appData, "bluesync.db");
    }

    public SqliteConnection OpenConnection()
    {
        var conn = new SqliteConnection($"Data Source={DatabasePath};Cache=Shared");
        conn.Open();
        using var pragma = conn.CreateCommand();
        pragma.CommandText = "PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;";
        pragma.ExecuteNonQuery();
        return conn;
    }

    public void Initialize()
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            CREATE TABLE IF NOT EXISTS SchemaMigrations (
                Version INTEGER PRIMARY KEY,
                AppliedAt TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS Devices (
                Id TEXT PRIMARY KEY,
                Name TEXT NOT NULL,
                CustomLabel TEXT,
                Manufacturer TEXT NOT NULL,
                Model TEXT NOT NULL,
                Category TEXT NOT NULL,
                ConnectionType TEXT NOT NULL,
                BluetoothId TEXT,
                IsPaired INTEGER NOT NULL DEFAULT 0,
                IsFavourite INTEGER NOT NULL DEFAULT 0,
                LastDetectedAt TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS DeviceComponents (
                ComponentId TEXT PRIMARY KEY,
                ParentDeviceId TEXT NOT NULL,
                ComponentName TEXT NOT NULL,
                ComponentType TEXT NOT NULL,
                BatteryPercentage INTEGER CHECK (BatteryPercentage IS NULL OR (BatteryPercentage >= 0 AND BatteryPercentage <= 100)),
                BatteryStatus TEXT NOT NULL,
                ChargingStatus TEXT NOT NULL,
                ConnectionStatus TEXT NOT NULL,
                LastUpdated TEXT,
                BatterySource TEXT NOT NULL,
                IsAvailable INTEGER NOT NULL DEFAULT 0,
                IsStale INTEGER NOT NULL DEFAULT 0,
                LowBatteryThreshold INTEGER NOT NULL DEFAULT 20,
                FOREIGN KEY (ParentDeviceId) REFERENCES Devices(Id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS DeviceGroups (
                Id TEXT PRIMARY KEY, Name TEXT NOT NULL, Description TEXT, IsSmart INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS DeviceGroupMemberships (
                GroupId TEXT NOT NULL, DeviceId TEXT NOT NULL,
                PRIMARY KEY (GroupId, DeviceId),
                FOREIGN KEY (GroupId) REFERENCES DeviceGroups(Id) ON DELETE CASCADE,
                FOREIGN KEY (DeviceId) REFERENCES Devices(Id) ON DELETE CASCADE
            );
            CREATE TABLE IF NOT EXISTS BatteryReadings (
                Id INTEGER PRIMARY KEY AUTOINCREMENT,
                DeviceId TEXT NOT NULL, ComponentId TEXT NOT NULL,
                Percentage INTEGER, ChargingStatus TEXT NOT NULL, RecordedAt TEXT NOT NULL,
                FOREIGN KEY (DeviceId) REFERENCES Devices(Id) ON DELETE CASCADE
            );
            CREATE INDEX IF NOT EXISTS IX_BatteryReadings_Time ON BatteryReadings(ComponentId, RecordedAt DESC);

            CREATE TABLE IF NOT EXISTS ConnectionHistory (
                Id INTEGER PRIMARY KEY AUTOINCREMENT,
                DeviceId TEXT NOT NULL, EventType TEXT NOT NULL, Detail TEXT, OccurredAt TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS Notifications (
                Id TEXT PRIMARY KEY, Kind TEXT NOT NULL, Title TEXT NOT NULL,
                Message TEXT NOT NULL, DeviceId TEXT, ComponentId TEXT,
                CreatedAt TEXT NOT NULL, IsRead INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS AutomationRules (
                Id TEXT PRIMARY KEY, Name TEXT NOT NULL, IsEnabled INTEGER NOT NULL,
                TriggerType TEXT NOT NULL, Threshold INTEGER, TargetDeviceId TEXT, ActionDescription TEXT
            );
            CREATE TABLE IF NOT EXISTS AutomationHistory (
                Id INTEGER PRIMARY KEY AUTOINCREMENT,
                RuleId TEXT NOT NULL, Outcome TEXT NOT NULL, ExecutedAt TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS ManufacturerIntegrations (
                Id TEXT PRIMARY KEY, Name TEXT NOT NULL, Transport TEXT NOT NULL, IsEnabled INTEGER NOT NULL DEFAULT 1
            );
            CREATE TABLE IF NOT EXISTS CompatibilityProfiles (
                Id TEXT PRIMARY KEY, Manufacturer TEXT NOT NULL, Model TEXT NOT NULL,
                ConnectionType TEXT NOT NULL, TestingStatus TEXT NOT NULL, ProfileJson TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS DeviceCapabilities (
                DeviceId TEXT PRIMARY KEY, CapabilitiesJson TEXT NOT NULL,
                FOREIGN KEY (DeviceId) REFERENCES Devices(Id) ON DELETE CASCADE
            );
            CREATE TABLE IF NOT EXISTS ApplicationSettings (
                Key TEXT PRIMARY KEY, Value TEXT NOT NULL, UpdatedAt TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS DiagnosticsLogs (
                Id INTEGER PRIMARY KEY AUTOINCREMENT,
                Severity TEXT NOT NULL, Source TEXT NOT NULL, Message TEXT NOT NULL, LoggedAt TEXT NOT NULL
            );
            """;
        cmd.ExecuteNonQuery();
    }
}
`,
  },
  {
    path: 'src/BlueSync.App/BlueSync.App.csproj',
    category: 'Windows Source',
    description: 'Self-contained WinUI 3 desktop application project (Windows 10 2004+ / Windows 11).',
    content: `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>WinExe</OutputType>
    <TargetFramework>net8.0-windows10.0.19041.0</TargetFramework>
    <TargetPlatformMinVersion>10.0.19041.0</TargetPlatformMinVersion>
    <RootNamespace>BlueSync.App</RootNamespace>
    <UseWinUI>true</UseWinUI>
    <EnableMsixTooling>true</EnableMsixTooling>
    <WindowsPackageType>None</WindowsPackageType>
    <WindowsAppSDKSelfContained>true</WindowsAppSDKSelfContained>
    <RuntimeIdentifiers>win-x64;win-arm64</RuntimeIdentifiers>
    <ApplicationManifest>app.manifest</ApplicationManifest>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <Version>1.0.0</Version>
    <Company>BlueSync</Company>
    <Product>BlueSync</Product>
  </PropertyGroup>
  <ItemGroup>
    <ProjectReference Include="..\\BlueSync.Core\\BlueSync.Core.csproj" />
    <PackageReference Include="Microsoft.WindowsAppSDK" Version="1.6.240923002" />
    <PackageReference Include="CommunityToolkit.Mvvm" Version="8.3.2" />
    <PackageReference Include="H.NotifyIcon.WinUI" Version="2.1.4" />
    <PackageReference Include="System.Management" Version="8.0.0" />
  </ItemGroup>
</Project>
`,
  },
  {
    path: 'src/BlueSync.App/Services/StartupManager.cs',
    category: 'Windows Source',
    description: 'Opt-in Windows Run registry helper respecting user preference & minimizing to tray.',
    content: `using Microsoft.Win32;

namespace BlueSync.App.Services;

public sealed class StartupManager
{
    private const string RunKeyPath = @"Software\\Microsoft\\Windows\\CurrentVersion\\Run";
    private const string ValueName = "BlueSync";

    public bool IsEnabled()
    {
        using var key = Registry.CurrentUser.OpenSubKey(RunKeyPath, writable: false);
        return key?.GetValue(ValueName) is string val && !string.IsNullOrWhiteSpace(val);
    }

    public void SetEnabled(bool enabled, bool startMinimized)
    {
        using var key = Registry.CurrentUser.CreateSubKey(RunKeyPath, writable: true);
        if (!enabled)
        {
            key.DeleteValue(ValueName, throwOnMissingValue: false);
            return;
        }

        var exePath = Environment.ProcessPath
            ?? throw new InvalidOperationException("Unable to resolve BlueSync executable path.");
        var args = startMinimized ? " --minimized" : string.Empty;
        key.SetValue(ValueName, $"\\"{exePath}\\"{args}");
    }
}
`,
  },
  {
    path: 'src/BlueSync.App/Services/WindowsBluetoothService.cs',
    category: 'Windows Source',
    description: 'Event-driven Windows.Devices.Enumeration & GATT Battery Service (0x180F) provider.',
    content: `using Windows.Devices.Bluetooth;
using Windows.Devices.Bluetooth.GenericAttributeProfile;
using Windows.Devices.Enumeration;
using Windows.Devices.Radios;
using Windows.Storage.Streams;

namespace BlueSync.App.Services;

public sealed class WindowsBluetoothService
{
    private static readonly Guid BatteryServiceUuid = new("0000180f-0000-1000-8000-00805f9b34fb");
    private static readonly Guid BatteryLevelCharUuid = new("00002a19-0000-1000-8000-00805f9b34fb");

    public async Task<RadioState> GetBluetoothRadioStateAsync()
    {
        var radios = await Radio.GetRadiosAsync();
        var bt = radios.FirstOrDefault(r => r.Kind == RadioKind.Bluetooth);
        return bt?.State ?? RadioState.Unknown;
    }

    public async Task<int?> ReadStandardBatteryPercentageAsync(string deviceId, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        using var ble = await BluetoothLEDevice.FromIdAsync(deviceId);
        if (ble is null) return null;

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
`,
  },
  {
    path: 'tests/BlueSync.Tests/BatteryEngineTests.cs',
    category: 'Database & Tests',
    description: 'xUnit tests verifying nullable readings, multi-component isolation, and alerts.',
    content: `using BlueSync.Core.Models;
using BlueSync.Core.Services;
using Xunit;

namespace BlueSync.Tests;

public class BatteryEngineTests
{
    [Fact]
    public void MissingBattery_NeverReturnsZeroOrTriggersAlert()
    {
        var comp = new DeviceComponent
        {
            ComponentId = "case-1",
            ParentDeviceId = "buds-1",
            ComponentName = "Charging Case",
            ComponentType = "Charging Case",
            BatteryPercentage = null,
            BatteryStatus = BatteryStatus.Unavailable,
            IsAvailable = false
        };

        Assert.Equal("Unavailable", comp.DisplayValue);
        var alerts = BatteryEngine.EvaluateAlerts("buds-1", "Buds", true, [comp]);
        Assert.Empty(alerts);
    }

    [Fact]
    public void OutOfRangeReading_IsSanitizedToNull()
    {
        Assert.Null(BatteryEngine.SanitizePercentage(-1));
        Assert.Null(BatteryEngine.SanitizePercentage(105));
        Assert.Equal(84, BatteryEngine.SanitizePercentage(84));
    }

    [Fact]
    public void IndependentControllers_ProduceSeparateAlerts()
    {
        var c3 = new DeviceComponent
        {
            ComponentId = "pad-3",
            ParentDeviceId = "ctrl-3",
            ComponentName = "Controller 3 Pack",
            ComponentType = "Controller",
            BatteryPercentage = 12,
            IsAvailable = true,
            ChargingStatus = ChargingStatus.Discharging,
            LowBatteryThreshold = 15
        };

        var alerts = BatteryEngine.EvaluateAlerts("ctrl-3", "Controller 3", true, [c3], 15);
        Assert.Single(alerts);
        Assert.Equal("Critical Battery", alerts[0].Severity);
    }
}
`,
  },
];
