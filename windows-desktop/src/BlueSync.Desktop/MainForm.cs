using System.Diagnostics;
using System.Text.Json;
using BlueSync.Core.Data;
using BlueSync.Core.Models;
using BlueSync.Desktop.Services;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace BlueSync.Desktop;

public sealed class MainForm : Form
{
    private readonly BlueSyncDb _db;
    private readonly StartupManager _startup;
    private readonly WindowsPortMonitorService _portMonitor;
    private readonly WindowsBluetoothService _bluetooth;
    private readonly WindowsMediaService _media = new();
    private readonly NotifyIcon _trayIcon;
    private readonly WebView2 _webView;
    private readonly System.Windows.Forms.Timer _monitorTimer;
    private readonly ToolStripMenuItem _pauseMenuItem;

    private DesktopSettings _settings;
    private bool _explicitExit;
    private bool _monitoringPaused;
    private readonly string _webRoot;

    public MainForm(
        BlueSyncDb db,
        StartupManager startup,
        WindowsPortMonitorService portMonitor,
        WindowsBluetoothService bluetooth,
        bool startMinimized)
    {
        _db = db;
        _startup = startup;
        _portMonitor = portMonitor;
        _bluetooth = bluetooth;
        _settings = _db.LoadDesktopSettings();
        _webRoot = Path.Combine(AppContext.BaseDirectory, "wwwroot");

        Text = "BlueSync — Bluetooth, Wireless & Port Management Centre";
        Width = 1360;
        Height = 860;
        MinimumSize = new Size(920, 620);
        StartPosition = FormStartPosition.CenterScreen;

        var iconPath = Path.Combine(AppContext.BaseDirectory, "assets", "bluesync.ico");
        Icon = File.Exists(iconPath) ? new Icon(iconPath) : SystemIcons.Application;

        _webView = new WebView2 { Dock = DockStyle.Fill };
        Controls.Add(_webView);

        var menu = new ContextMenuStrip();
        menu.Items.Add("Open BlueSync", null, (_, _) => RestoreWindow());
        menu.Items.Add("Ports & Connections", null, (_, _) => RestoreAndHint("ports"));
        menu.Items.Add("Battery Overview", null, (_, _) => RestoreAndHint("battery"));
        menu.Items.Add("Settings", null, (_, _) => RestoreAndHint("settings"));
        menu.Items.Add(new ToolStripSeparator());
        _pauseMenuItem = new ToolStripMenuItem("Pause Monitoring", null, (_, _) => TogglePause());
        menu.Items.Add(_pauseMenuItem);
        menu.Items.Add("Exit BlueSync", null, (_, _) => ExitApplication());

        _trayIcon = new NotifyIcon
        {
            Icon = Icon,
            Text = "BlueSync — Monitoring Active",
            ContextMenuStrip = menu,
            Visible = true
        };
        _trayIcon.DoubleClick += (_, _) => RestoreWindow();

        _monitorTimer = new System.Windows.Forms.Timer
        {
            Interval = Math.Max(10, _settings.PollingIntervalSeconds) * 1000
        };
        _monitorTimer.Tick += async (_, _) => await RunBackgroundTickAsync();
        if (_settings.EnableBackgroundMonitoring)
        {
            _monitorTimer.Start();
        }

        _portMonitor.TopologyChanged += (_, msg) =>
        {
            if (_monitoringPaused) return;
            BeginInvoke(() =>
            {
                if (_settings.EnableBackgroundNotifications && !Visible)
                {
                    _trayIcon.ShowBalloonTip(3500, "BlueSync Hardware Update", msg, ToolTipIcon.Info);
                }
                _ = PushNativeSnapshotAsync();
            });
        };

        FormClosing += OnFormClosing;
        Resize += OnFormResize;
        Load += async (_, _) =>
        {
            await InitializeWebViewAsync();
            if (startMinimized || _settings.StartMinimized)
            {
                HideToTray(showTip: false);
            }
        };
    }

    private async Task InitializeWebViewAsync()
    {
        try
        {
            var userDataFolder = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "BlueSync",
                "WebView2");
            Directory.CreateDirectory(userDataFolder);

            var env = await CoreWebView2Environment.CreateAsync(null, userDataFolder);
            await _webView.EnsureCoreWebView2Async(env);

            var core = _webView.CoreWebView2;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = true;
            core.Settings.IsStatusBarEnabled = false;

            if (Directory.Exists(_webRoot))
            {
                core.SetVirtualHostNameToFolderMapping(
                    "bluesync.local",
                    _webRoot,
                    CoreWebView2HostResourceAccessKind.Allow);
                core.WebMessageReceived += OnWebMessageReceived;
                core.NavigationCompleted += async (_, _) => await PushNativeSnapshotAsync();
                core.Navigate("https://bluesync.local/index.html");
            }
            else
            {
                core.NavigateToString("<html><body style='font-family:Segoe UI;padding:32px'><h2>BlueSync</h2><p>UI assets missing from wwwroot folder.</p></body></html>");
            }
        }
        catch (WebView2RuntimeNotFoundException)
        {
            var choice = MessageBox.Show(
                "BlueSync needs the Microsoft Edge WebView2 Runtime to display its desktop interface.\n\nOpen Microsoft's official download page?",
                "BlueSync — WebView2 Required",
                MessageBoxButtons.YesNo,
                MessageBoxIcon.Information);
            if (choice == DialogResult.Yes)
            {
                Process.Start(new ProcessStartInfo("https://go.microsoft.com/fwlink/p/?LinkId=2124703")
                {
                    UseShellExecute = true
                });
            }
        }
        catch (Exception ex)
        {
            _db.LogEvent("Error", "WebView2", ex.Message);
            MessageBox.Show($"Failed to start BlueSync UI: {ex.Message}", "BlueSync Error",
                MessageBoxButtons.OK, MessageBoxIcon.Error);
        }
    }

    private async void OnWebMessageReceived(object? sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        try
        {
            using var doc = JsonDocument.Parse(e.WebMessageAsJson);
            var type = doc.RootElement.TryGetProperty("type", out var t) ? t.GetString() : null;

            switch (type)
            {
                case "GET_SNAPSHOT":
                    await PushNativeSnapshotAsync();
                    break;
                case "MEDIA_COMMAND":
                    if (doc.RootElement.TryGetProperty("command", out var cmdEl))
                    {
                        var cmd = cmdEl.GetString() ?? string.Empty;
                        double? val = doc.RootElement.TryGetProperty("value", out var valEl) && valEl.ValueKind == JsonValueKind.Number
                            ? valEl.GetDouble()
                            : null;
                        await _media.ExecuteCommandAsync(cmd, val);
                        await Task.Delay(120);
                        await PushNativeSnapshotAsync();
                    }
                    break;
                case "SET_BLUETOOTH_RADIO":
                    if (doc.RootElement.TryGetProperty("enabled", out var enEl))
                    {
                        await _bluetooth.SetRadioStateAsync(enEl.GetBoolean());
                        await PushNativeSnapshotAsync();
                    }
                    break;
                case "SAVE_SETTINGS":
                    if (doc.RootElement.TryGetProperty("settings", out var sEl))
                    {
                        var next = JsonSerializer.Deserialize<DesktopSettings>(
                            sEl.GetRawText(),
                            new JsonSerializerOptions { PropertyNameCaseInsensitive = true });
                        if (next is not null)
                        {
                            _settings = next;
                            _db.SaveDesktopSettings(next);
                            _startup.SetEnabled(next.StartWithWindows, next.StartMinimized);
                            _monitorTimer.Interval = Math.Max(10, next.PollingIntervalSeconds) * 1000;
                            if (next.EnableBackgroundMonitoring && !_monitoringPaused) _monitorTimer.Start();
                            else _monitorTimer.Stop();
                        }
                    }
                    break;
                case "MINIMIZE_TO_TRAY":
                    HideToTray(showTip: true);
                    break;
                case "EXIT_APP":
                    ExitApplication();
                    break;
            }
        }
        catch (Exception ex)
        {
            _db.LogEvent("Warning", "Bridge", ex.Message);
        }
    }

    private async Task RunBackgroundTickAsync()
    {
        if (_monitoringPaused || !_settings.EnableBackgroundMonitoring) return;
        try
        {
            var btDevices = await _bluetooth.ScanPairedDevicesAsync(CancellationToken.None);
            foreach (var d in btDevices)
            {
                if (d.IsConnected && d.BatteryPercentage is int pct && pct <= _settings.CriticalBatteryThreshold)
                {
                    if (_settings.EnableBackgroundNotifications && !Visible)
                    {
                        _trayIcon.ShowBalloonTip(
                            4000,
                            $"Low Battery: {d.Name}",
                            $"{d.Name} is at {pct}% battery.",
                            ToolTipIcon.Warning);
                    }
                }
            }
            await PushNativeSnapshotAsync();
        }
        catch (Exception ex)
        {
            _db.LogEvent("Warning", "Monitor", ex.Message);
        }
    }

    private async Task PushNativeSnapshotAsync()
    {
        if (_webView.CoreWebView2 is null) return;
        var ports = _portMonitor.SnapshotAllConnections();
        var battery = _portMonitor.ReadLaptopBattery();
        var radioState = await _bluetooth.GetRadioStateAsync();
        var btDevices = await _bluetooth.ScanPairedDevicesAsync(CancellationToken.None);
        var media = await _media.GetCurrentSnapshotAsync();

        var payload = JsonSerializer.Serialize(new
        {
            type = "NATIVE_SNAPSHOT",
            radioState,
            laptopBattery = battery,
            ports,
            bluetoothDevices = btDevices,
            media,
            settings = _settings,
            timestamp = DateTimeOffset.UtcNow.ToString("O")
        }, new JsonSerializerOptions { PropertyNamingPolicy = JsonNamingPolicy.CamelCase });

        _webView.CoreWebView2.PostWebMessageAsJson(payload);
    }

    private void OnFormClosing(object? sender, FormClosingEventArgs e)
    {
        if (!_explicitExit && _settings.CloseToTray && _settings.EnableBackgroundMonitoring)
        {
            e.Cancel = true;
            HideToTray(showTip: true);
        }
    }

    private void OnFormResize(object? sender, EventArgs e)
    {
        if (WindowState == FormWindowState.Minimized && _settings.MinimizeToTray)
        {
            HideToTray(showTip: false);
        }
    }

    private void HideToTray(bool showTip)
    {
        Hide();
        if (showTip && _settings.EnableBackgroundNotifications)
        {
            _trayIcon.ShowBalloonTip(
                2500,
                "BlueSync is still monitoring",
                "Right-click the BlueSync tray icon to reopen, check ports, or exit.",
                ToolTipIcon.Info);
        }
    }

    public void RestoreWindow()
    {
        Show();
        if (WindowState == FormWindowState.Minimized)
        {
            WindowState = FormWindowState.Normal;
        }
        Activate();
    }

    private void RestoreAndHint(string section)
    {
        RestoreWindow();
        if (_webView.CoreWebView2 is not null)
        {
            var msg = JsonSerializer.Serialize(new { type = "NAVIGATE", section });
            _webView.CoreWebView2.PostWebMessageAsJson(msg);
        }
    }

    private void TogglePause()
    {
        _monitoringPaused = !_monitoringPaused;
        _pauseMenuItem.Text = _monitoringPaused ? "Resume Monitoring" : "Pause Monitoring";
        _trayIcon.Text = _monitoringPaused
            ? "BlueSync — Monitoring Paused"
            : "BlueSync — Monitoring Active";
    }

    public void ExitApplication()
    {
        _explicitExit = true;
        _monitorTimer.Stop();
        _monitorTimer.Dispose();
        _trayIcon.Visible = false;
        _trayIcon.Dispose();
        _portMonitor.Dispose();
        Application.Exit();
    }
}
