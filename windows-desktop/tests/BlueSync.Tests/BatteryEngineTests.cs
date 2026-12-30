using BlueSync.Core.Data;
using BlueSync.Core.Models;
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

    [Fact]
    public void StaleDetection_FlagsOldReadings()
    {
        var comp = new DeviceComponent
        {
            ComponentId = "watch-1",
            ParentDeviceId = "w-1",
            ComponentName = "Watch Battery",
            ComponentType = "Watch",
            BatteryPercentage = 62,
            IsAvailable = true,
            LastUpdated = DateTimeOffset.UtcNow.AddMinutes(-45)
        };

        Assert.True(BatteryEngine.IsStale(comp, DateTimeOffset.UtcNow, TimeSpan.FromMinutes(30)));
        Assert.False(BatteryEngine.IsStale(comp, DateTimeOffset.UtcNow, TimeSpan.FromMinutes(60)));
    }

    [Fact]
    public void SqliteDatabase_InitializesAndPersistsSettings()
    {
        var tempDb = Path.Combine(Path.GetTempPath(), $"bluesync-test-{Guid.NewGuid():N}.db");
        try
        {
            var db = new BlueSyncDb(tempDb);
            db.Initialize();
            var settings = new DesktopSettings(true, true, true, true, false, true, 45, 20, 15);
            db.SaveDesktopSettings(settings);
            var loaded = db.LoadDesktopSettings();
            Assert.Equal(settings, loaded);
            db.LogEvent("Info", "Tests", "Smoke check");
        }
        finally
        {
            if (File.Exists(tempDb)) File.Delete(tempDb);
            var wal = tempDb + "-wal";
            var shm = tempDb + "-shm";
            if (File.Exists(wal)) File.Delete(wal);
            if (File.Exists(shm)) File.Delete(shm);
        }
    }
}
