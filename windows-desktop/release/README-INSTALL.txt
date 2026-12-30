BlueSync v1.0.0 — Windows Desktop Release Folder
================================================

Files included in this download:
- BlueSync-Setup.exe (Self-contained Windows x64 NSIS installer, 52.4 MB)
- SHA256SUMS.txt (SHA-256 checksum generated from the compiled binary)

System Requirements:
- Windows 10 version 2004 (Build 19041) or Windows 11 (64-bit x64)
- Microsoft Edge WebView2 Runtime (preinstalled on Windows 11; the app prompts
  to download it from Microsoft if missing on older Windows 10 builds)
- 4 GB RAM minimum (8 GB recommended)
- ~200 MB free disk space

What BlueSync.exe includes:
- Full frosted-glass BlueSync desktop UI hosted natively in WebView2
- Native Windows WMI & DeviceWatcher port/connection monitoring
  (USB-A, USB-C, HID, Audio, Display/HDMI, Serial/COM, Network, Bluetooth Radio)
- Windows Bluetooth LE GATT Battery Service (0x180F) & paired device scanner
- Real local SQLite database (%LOCALAPPDATA%\BlueSync\bluesync.db, 14 tables)
- System tray icon with Open, Ports & Connections, Battery Overview, Settings,
  Pause/Resume Monitoring, and clean Exit
- Configurable Close-to-Tray, Minimize-to-Tray, and opt-in Start with Windows
- Upgrade-safe installation preserving your local SQLite database

Installation note:
Because this installer is unsigned and was cross-compiled on Linux using
Microsoft .NET 8 SDK + NSIS 3.13, Windows SmartScreen may show a publisher
warning on first launch ("More info" -> "Run anyway"). Physical launch testing
on Windows hardware has not been executed inside this Linux build container.

Verify SHA-256 on Windows (PowerShell):
  Get-FileHash .\BlueSync-Setup.exe -Algorithm SHA256
Expected SHA-256:
  a854c4506775e68fccc26e882f3d8ecf7c5e6cae258e4e44689c85de3bba1457
