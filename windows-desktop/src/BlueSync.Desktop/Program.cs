using BlueSync.Core.Data;
using BlueSync.Desktop.Services;

namespace BlueSync.Desktop;

internal static class Program
{
    private static Mutex? _singleInstance;

    [STAThread]
    private static void Main(string[] args)
    {
        _singleInstance = new Mutex(initiallyOwned: true, @"Global\BlueSync.Desktop.SingleInstance", out var isNew);
        if (!isNew)
        {
            return;
        }

        ApplicationConfiguration.Initialize();

        var db = new BlueSyncDb();
        try
        {
            db.Initialize();
            db.LogEvent("Info", "App", "BlueSync Desktop started");
        }
        catch (Exception ex)
        {
            WriteCrashLog(ex);
        }

        var startup = new StartupManager();
        var portMonitor = new WindowsPortMonitorService();
        portMonitor.StartHotPlugWatchers();
        var bluetooth = new WindowsBluetoothService();
        var startMinimized = args.Contains("--minimized", StringComparer.OrdinalIgnoreCase);

        Application.ThreadException += (_, e) => WriteCrashLog(e.Exception);
        AppDomain.CurrentDomain.UnhandledException += (_, e) =>
        {
            if (e.ExceptionObject is Exception ex) WriteCrashLog(ex);
        };

        try
        {
            Application.Run(new MainForm(db, startup, portMonitor, bluetooth, startMinimized));
        }
        finally
        {
            portMonitor.Dispose();
            _singleInstance.ReleaseMutex();
            _singleInstance.Dispose();
        }
    }

    private static void WriteCrashLog(Exception ex)
    {
        try
        {
            var dir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "BlueSync");
            Directory.CreateDirectory(dir);
            File.AppendAllText(
                Path.Combine(dir, "bluesync.log"),
                $"[{DateTimeOffset.UtcNow:O}] {ex}\n\n");
        }
        catch
        {
            // Ignore logging failures during crash reporting.
        }
    }
}
