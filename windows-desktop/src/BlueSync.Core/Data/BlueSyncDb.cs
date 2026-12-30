using Microsoft.Data.Sqlite;
using BlueSync.Core.Models;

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

    public void SaveSetting(string key, string value)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            INSERT INTO ApplicationSettings (Key, Value, UpdatedAt)
            VALUES ($key, $val, $now)
            ON CONFLICT(Key) DO UPDATE SET Value = excluded.Value, UpdatedAt = excluded.UpdatedAt;
            """;
        cmd.Parameters.AddWithValue("$key", key);
        cmd.Parameters.AddWithValue("$val", value);
        cmd.Parameters.AddWithValue("$now", DateTimeOffset.UtcNow.ToString("O"));
        cmd.ExecuteNonQuery();
    }

    public string? GetSetting(string key)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT Value FROM ApplicationSettings WHERE Key = $key;";
        cmd.Parameters.AddWithValue("$key", key);
        return cmd.ExecuteScalar() as string;
    }

    public void LogEvent(string severity, string source, string message)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            INSERT INTO DiagnosticsLogs (Severity, Source, Message, LoggedAt)
            VALUES ($sev, $src, $msg, $now);
            """;
        cmd.Parameters.AddWithValue("$sev", severity);
        cmd.Parameters.AddWithValue("$src", source);
        cmd.Parameters.AddWithValue("$msg", message);
        cmd.Parameters.AddWithValue("$now", DateTimeOffset.UtcNow.ToString("O"));
        cmd.ExecuteNonQuery();
    }

    public DesktopSettings LoadDesktopSettings()
    {
        bool Bool(string k, bool def) => bool.TryParse(GetSetting(k), out var b) ? b : def;
        int Int(string k, int def) => int.TryParse(GetSetting(k), out var v) ? v : def;
        return new DesktopSettings(
            StartWithWindows: Bool("startWithWindows", false),
            StartMinimized: Bool("startMinimized", false),
            EnableBackgroundMonitoring: Bool("enableBackgroundMonitoring", true),
            MinimizeToTray: Bool("minimizeToTray", true),
            CloseToTray: Bool("closeToTray", true),
            EnableBackgroundNotifications: Bool("enableBackgroundNotifications", true),
            PollingIntervalSeconds: Math.Clamp(Int("pollingIntervalSeconds", 60), 10, 3600),
            CriticalBatteryThreshold: Math.Clamp(Int("criticalBatteryThreshold", 15), 5, 50),
            StaleAfterMinutes: Math.Clamp(Int("staleAfterMinutes", 30), 5, 240));
    }

    public void SaveDesktopSettings(DesktopSettings s)
    {
        SaveSetting("startWithWindows", s.StartWithWindows.ToString());
        SaveSetting("startMinimized", s.StartMinimized.ToString());
        SaveSetting("enableBackgroundMonitoring", s.EnableBackgroundMonitoring.ToString());
        SaveSetting("minimizeToTray", s.MinimizeToTray.ToString());
        SaveSetting("closeToTray", s.CloseToTray.ToString());
        SaveSetting("enableBackgroundNotifications", s.EnableBackgroundNotifications.ToString());
        SaveSetting("pollingIntervalSeconds", s.PollingIntervalSeconds.ToString());
        SaveSetting("criticalBatteryThreshold", s.CriticalBatteryThreshold.ToString());
        SaveSetting("staleAfterMinutes", s.StaleAfterMinutes.ToString());
    }
}
