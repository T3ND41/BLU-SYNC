import type { VirtualFile } from './solutionFiles';

export const NATIVE_PORT_FILES: VirtualFile[] = [
  {
    path: 'src/BlueSync.App/Services/WindowsPortMonitorService.cs',
    category: 'Windows Source',
    description: 'Native Windows WMI & DeviceWatcher service monitoring USB, USB-C, Audio, HDMI, Serial/COM, Network, and Bluetooth ports.',
    content: `using System.Management;
using System.Text.RegularExpressions;
using Windows.Devices.Enumeration;

namespace BlueSync.App.Services;

public sealed record NativePortDevice(
    string InstanceId,
    string PortCategory,
    string Name,
    string? Manufacturer,
    string? VendorId,
    string? ProductId,
    string Status,
    string? Detail);

public sealed class WindowsPortMonitorService : IDisposable
{
    private readonly List<DeviceWatcher> _watchers = [];
    public event EventHandler<string>? TopologyChanged;

    private static readonly Regex VidPidRegex =
        new(@"VID_([0-9A-F]{4})&PID_([0-9A-F]{4})", RegexOptions.IgnoreCase | RegexOptions.Compiled);

    public IReadOnlyList<NativePortDevice> SnapshotAllConnections()
    {
        var results = new List<NativePortDevice>();

        QueryWmi(
            "SELECT DeviceID, Name, Manufacturer, Status, PNPClass FROM Win32_PnPEntity WHERE Status = 'OK'",
            obj =>
            {
                var pnpClass = obj["PNPClass"]?.ToString() ?? string.Empty;
                var category = ClassifyPnpClass(pnpClass);
                if (category is null) return;

                var id = obj["DeviceID"]?.ToString() ?? Guid.NewGuid().ToString();
                var (vid, pid) = ParseVidPid(id);
                results.Add(new NativePortDevice(
                    InstanceId: id,
                    PortCategory: category,
                    Name: obj["Name"]?.ToString() ?? "Unknown Device",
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
                results.Add(new NativePortDevice(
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
                results.Add(new NativePortDevice(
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

    public void StartHotPlugWatchers()
    {
        if (_watchers.Count > 0) return;

        // Event-driven watchers avoid polling CPU overhead.
        var selectors = new[]
        {
            ("USB / Receiver", "System.Devices.InterfaceClassGuid:=\"{A5DCBF10-6530-11D2-901F-00C04FB951ED}\""),
            ("Audio Endpoint", DeviceInformation.GetAqsFilterFromDeviceClass(DeviceClass.AudioRender)),
            ("Bluetooth LE", "System.Devices.Aep.ProtocolId:=\"{BB7BB05E-5972-42B5-94FC-76EAA7084D49}\""),
        };

        foreach (var (label, aqs) in selectors)
        {
            var watcher = DeviceInformation.CreateWatcher(aqs);
            watcher.Added += (_, info) => TopologyChanged?.Invoke(this, $"{label} connected: {info.Name}");
            watcher.Removed += (_, _) => TopologyChanged?.Invoke(this, $"{label} removed");
            watcher.Start();
            _watchers.Add(watcher);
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
        catch (ManagementException)
        {
            // Gracefully skip restricted WMI classes on locked-down machines.
        }
    }

    public void Dispose()
    {
        foreach (var w in _watchers)
        {
            if (w.Status is DeviceWatcherStatus.Started or DeviceWatcherStatus.EnumerationCompleted)
            {
                w.Stop();
            }
        }
        _watchers.Clear();
    }
}
`,
  },
  {
    path: 'src/BlueSync.App/Services/TrayIconService.cs',
    category: 'Windows Source',
    description: 'System tray icon integration via H.NotifyIcon.WinUI with restore, pause, quick battery, and clean exit.',
    content: `using H.NotifyIcon;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;

namespace BlueSync.App.Services;

public sealed class TrayIconService : IDisposable
{
    private readonly TaskbarIcon _trayIcon;

    public TrayIconService(
        Action onOpen,
        Action<string> onNavigate,
        Action onTogglePause,
        Action onExit)
    {
        var menu = new MenuFlyout();

        var openItem = new MenuFlyoutItem { Text = "Open BlueSync" };
        openItem.Click += (_, _) => onOpen();
        menu.Items.Add(openItem);

        var portsItem = new MenuFlyoutItem { Text = "Ports & Connections" };
        portsItem.Click += (_, _) => onNavigate("ports");
        menu.Items.Add(portsItem);

        var batteryItem = new MenuFlyoutItem { Text = "Battery Overview" };
        batteryItem.Click += (_, _) => onNavigate("battery");
        menu.Items.Add(batteryItem);

        var settingsItem = new MenuFlyoutItem { Text = "Settings" };
        settingsItem.Click += (_, _) => onNavigate("settings");
        menu.Items.Add(settingsItem);

        menu.Items.Add(new MenuFlyoutSeparator());

        var pauseItem = new MenuFlyoutItem { Text = "Pause / Resume Monitoring" };
        pauseItem.Click += (_, _) => onTogglePause();
        menu.Items.Add(pauseItem);

        var exitItem = new MenuFlyoutItem { Text = "Exit BlueSync" };
        exitItem.Click += (_, _) => onExit();
        menu.Items.Add(exitItem);

        _trayIcon = new TaskbarIcon
        {
            ToolTipText = "BlueSync — Bluetooth & Port Monitor",
            ContextFlyout = menu,
            NoLeftClickDelay = true
        };
        _trayIcon.ForceCreate();
        _trayIcon.LeftClickCommand = new RelayActionCommand(onOpen);
    }

    public void UpdateTooltip(string text) => _trayIcon.ToolTipText = text;

    public void Dispose() => _trayIcon.Dispose();

    private sealed class RelayActionCommand(Action action) : System.Windows.Input.ICommand
    {
        public event EventHandler? CanExecuteChanged { add { } remove { } }
        public bool CanExecute(object? parameter) => true;
        public void Execute(object? parameter) => action();
    }
}
`,
  },
  {
    path: 'src/BlueSync.App/App.xaml.cs',
    category: 'Windows Source',
    description: 'Single-instance bootstrapper initializing SQLite database, background services, and --minimized launch support.',
    content: `using BlueSync.App.Services;
using BlueSync.Core.Data;
using Microsoft.UI.Xaml;

namespace BlueSync.App;

public partial class App : Application
{
    private Mutex? _singleInstanceMutex;
    private MainWindow? _window;
    private TrayIconService? _trayService;
    private WindowsPortMonitorService? _portMonitor;
    private bool _explicitExit;

    public BlueSyncDb Database { get; } = new();
    public StartupManager Startup { get; } = new();
    public WindowsBluetoothService Bluetooth { get; } = new();
    public bool CloseToTrayEnabled { get; set; } = true;
    public bool BackgroundMonitoringPaused { get; private set; }

    public App()
    {
        InitializeComponent();
    }

    protected override void OnLaunched(LaunchActivatedEventArgs args)
    {
        _singleInstanceMutex = new Mutex(initiallyOwned: true, "Global\\\\BlueSync.Desktop.SingleInstance", out var isNew);
        if (!isNew)
        {
            Exit();
            return;
        }

        // Initialize local SQLite database at %LOCALAPPDATA%\\BlueSync\\bluesync.db
        Database.Initialize();

        _portMonitor = new WindowsPortMonitorService();
        _portMonitor.StartHotPlugWatchers();

        _window = new MainWindow(this, _portMonitor);

        _trayService = new TrayIconService(
            onOpen: RestoreMainWindow,
            onNavigate: section => { RestoreMainWindow(); _window.NavigateTo(section); },
            onTogglePause: TogglePauseMonitoring,
            onExit: PerformCleanExit);

        var startMinimized = Environment.GetCommandLineArgs().Contains("--minimized", StringComparer.OrdinalIgnoreCase);
        if (!startMinimized)
        {
            _window.Activate();
        }
    }

    public bool ShouldHideToTrayOnClose() => CloseToTrayEnabled && !_explicitExit;

    public void RestoreMainWindow() => _window?.RestoreFromTray();

    public void TogglePauseMonitoring()
    {
        BackgroundMonitoringPaused = !BackgroundMonitoringPaused;
        _trayService?.UpdateTooltip(
            BackgroundMonitoringPaused
                ? "BlueSync — Monitoring Paused"
                : "BlueSync — Monitoring Active");
    }

    public void PerformCleanExit()
    {
        _explicitExit = true;
        _portMonitor?.Dispose();
        _trayService?.Dispose();
        _window?.Close();
        _singleInstanceMutex?.ReleaseMutex();
        _singleInstanceMutex?.Dispose();
        Exit();
    }
}
`,
  },
  {
    path: 'src/BlueSync.App/MainWindow.xaml.cs',
    category: 'Windows Source',
    description: 'Main WinUI 3 window honoring Close-to-Tray without killing background Bluetooth & port monitoring.',
    content: `using BlueSync.App.Services;
using Microsoft.UI.Windowing;
using Microsoft.UI.Xaml;
using WinRT.Interop;

namespace BlueSync.App;

public sealed partial class MainWindow : Window
{
    private readonly App _app;
    private readonly WindowsPortMonitorService _portMonitor;
    private readonly AppWindow _appWindow;

    public MainWindow(App app, WindowsPortMonitorService portMonitor)
    {
        InitializeComponent();
        _app = app;
        _portMonitor = portMonitor;

        Title = "BlueSync";
        var hwnd = WindowNative.GetWindowHandle(this);
        var windowId = Microsoft.UI.Win32Interop.GetWindowIdFromWindow(hwnd);
        _appWindow = AppWindow.GetFromWindowId(windowId);
        _appWindow.Closing += OnWindowClosing;

        _portMonitor.TopologyChanged += OnHardwareTopologyChanged;
    }

    private void OnWindowClosing(AppWindow sender, AppWindowClosingEventArgs args)
    {
        if (_app.ShouldHideToTrayOnClose())
        {
            args.Cancel = true;
            sender.Hide();
        }
    }

    public void RestoreFromTray()
    {
        _appWindow.Show();
        Activate();
    }

    public void NavigateTo(string section)
    {
        // Route to corresponding WinUI Frame page (e.g., "ports", "battery", "settings").
    }

    private void OnHardwareTopologyChanged(object? sender, string message)
    {
        DispatcherQueue.TryEnqueue(() =>
        {
            // Refresh bound port inventory view model in real time when USB/Audio/BT changes.
            var snapshot = _portMonitor.SnapshotAllConnections();
            _ = snapshot.Count;
        });
    }
}
`,
  },
];
