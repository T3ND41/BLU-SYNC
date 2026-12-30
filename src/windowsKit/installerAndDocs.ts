import type { VirtualFile } from './solutionFiles';

export const INSTALLER_AND_DOC_FILES: VirtualFile[] = [
  {
    path: 'installer/BlueSync.iss',
    category: 'Installer',
    description: 'Inno Setup 6 script producing BlueSync-Setup.exe with upgrades, shortcuts, and data preservation.',
    content: `; BlueSync Windows Installer (Inno Setup 6)
; Build on Windows: iscc installer\\BlueSync.iss
#define MyAppName "BlueSync"
#define MyAppVersion "1.0.0"
#define MyAppPublisher "BlueSync"
#define MyAppExeName "BlueSync.App.exe"

[Setup]
AppId={{8D6B4F0E-4B1B-4C7A-9B0D-BLUESYNC1000}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}
DefaultDirName={autopf}\\{#MyAppName}
DefaultGroupName={#MyAppName}
OutputDir=..\\release
OutputBaseFilename=BlueSync-Setup
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
UninstallDisplayIcon={app}\\{#MyAppExeName}
CloseApplications=yes

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Create a &desktop shortcut"; GroupDescription: "Additional shortcuts:"; Flags: unchecked
Name: "startup"; Description: "Start BlueSync when Windows starts (minimized to tray)"; GroupDescription: "Background operation:"; Flags: unchecked

[Files]
Source: "..\\publish\\win-x64\\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\\{#MyAppName}"; Filename: "{app}\\{#MyAppExeName}"
Name: "{autodesktop}\\{#MyAppName}"; Filename: "{app}\\{#MyAppExeName}"; Tasks: desktopicon

[Registry]
; Opt-in only — never secretly added without user task selection.
Root: HKCU; Subkey: "Software\\Microsoft\\Windows\\CurrentVersion\\Run"; ValueType: string; ValueName: "BlueSync"; ValueData: """{app}\\{#MyAppExeName}"" --minimized"; Flags: uninsdeletevalue; Tasks: startup

[Run]
Filename: "{app}\\{#MyAppExeName}"; Description: "Launch {#MyAppName}"; Flags: nowait postinstall skipifsilent

[Code]
// Preserves %LOCALAPPDATA%\\BlueSync\\bluesync.db across upgrades and clean uninstall prompt.
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usPostUninstall then
  begin
    if MsgBox('Do you want to remove saved BlueSync settings and device history from LocalAppData?', mbConfirmation, MB_YESNO) = IDYES then
    begin
      DelTree(ExpandConstant('{localappdata}\\BlueSync'), True, True, True);
    end;
  end;
end;
`,
  },
  {
    path: 'installer/Product.wxs',
    category: 'Installer',
    description: 'WiX v4 XML package definition producing BlueSync-Setup.msi.',
    content: `<?xml version="1.0" encoding="utf-8"?>
<Wix xmlns="http://wixtoolset.org/schemas/v4/wxs">
  <Package
    Name="BlueSync"
    Manufacturer="BlueSync"
    Version="1.0.0.0"
    UpgradeCode="9A2D6E4C-7C11-4F81-A8A4-BLUESYNC2000"
    Scope="perMachine">
    <MajorUpgrade DowngradeErrorMessage="A newer version of BlueSync is already installed." />
    <MediaTemplate EmbedCab="yes" />

    <StandardDirectory Id="ProgramFiles64Folder">
      <Directory Id="INSTALLFOLDER" Name="BlueSync" />
    </StandardDirectory>

    <StandardDirectory Id="ProgramMenuFolder">
      <Directory Id="ApplicationProgramsFolder" Name="BlueSync" />
    </StandardDirectory>

    <Feature Id="MainApplication" Title="BlueSync Desktop Application" Level="1">
      <ComponentGroupRef Id="BlueSyncFiles" />
      <ComponentRef Id="StartMenuShortcut" />
    </Feature>

    <ComponentGroup Id="BlueSyncFiles" Directory="INSTALLFOLDER">
      <Files Include="..\\publish\\win-x64\\**" />
    </ComponentGroup>

    <Component Id="StartMenuShortcut" Directory="ApplicationProgramsFolder" Guid="*">
      <Shortcut Id="BlueSyncStartMenuShortcut"
                Name="BlueSync"
                Description="Universal Bluetooth and Wireless Device Management Centre"
                Target="[INSTALLFOLDER]BlueSync.App.exe"
                WorkingDirectory="INSTALLFOLDER" />
      <RemoveFolder Id="CleanUpShortCut" Directory="ApplicationProgramsFolder" On="uninstall" />
      <RegistryValue Root="HKCU" Key="Software\\BlueSync" Name="installed" Type="integer" Value="1" KeyPath="yes" />
    </Component>
  </Package>
</Wix>
`,
  },
  {
    path: 'build-release.ps1',
    category: 'Installer',
    description: 'PowerShell script to test, publish self-contained WinUI 3, build EXE/MSI, and generate SHA-256.',
    content: `# BlueSync Windows Release Build Script
# Run on Windows 10/11 with .NET 8 SDK, Inno Setup 6 (iscc), and optional WiX v4 (wix).
$ErrorActionPreference = "Stop"

Write-Host "1. Running BlueSync.Tests..." -ForegroundColor Cyan
dotnet test BlueSync.sln -c Release

Write-Host "2. Publishing self-contained win-x64 binary..." -ForegroundColor Cyan
dotnet publish src\\BlueSync.App\\BlueSync.App.csproj \`
  -c Release \`
  -r win-x64 \`
  --self-contained true \`
  -p:PublishSingleFile=false \`
  -o publish\\win-x64

New-Item -ItemType Directory -Force -Path release | Out-Null

Write-Host "3. Building BlueSync-Setup.exe (Inno Setup 6)..." -ForegroundColor Cyan
if (Get-Command iscc -ErrorAction SilentlyContinue) {
  iscc installer\\BlueSync.iss
} else {
  Write-Warning "Inno Setup (iscc) not found in PATH. Install Inno Setup 6 to generate BlueSync-Setup.exe."
}

Write-Host "4. Building BlueSync-Setup.msi (WiX v4)..." -ForegroundColor Cyan
if (Get-Command wix -ErrorAction SilentlyContinue) {
  wix build installer\\Product.wxs -o release\\BlueSync-Setup.msi
} else {
  Write-Warning "WiX Toolset v4 (wix) not found in PATH. Skipping MSI package."
}

Write-Host "5. Generating SHA-256 checksums..." -ForegroundColor Cyan
$checksumFile = "release\\SHA256SUMS.txt"
if (Test-Path $checksumFile) { Remove-Item $checksumFile }
Get-ChildItem release -Include *.exe,*.msi -File | ForEach-Object {
  $hash = (Get-FileHash $_.FullName -Algorithm SHA256).Hash
  "$hash  $($_.Name)" | Tee-Object -FilePath $checksumFile -Append
}

Write-Host "Release folder ready at .\\release" -ForegroundColor Green
`,
  },
  {
    path: 'docs/README.md',
    category: 'Documentation',
    description: 'Overview, build prerequisites, and honest verification status.',
    content: `# BlueSync — Universal Bluetooth & Wireless Device Management Centre

BlueSync is a native Windows 10/11 desktop companion designed in C# / WinUI 3 with SQLite persistence, a universal multi-component battery engine, and Windows system tray background monitoring.

## Verification & Build Transparency
- This package was generated inside a Linux web workspace without .NET SDK, WinUI 3, Inno Setup, or WiX.
- **Not yet compiled in this environment:** \`BlueSync-Setup.exe\`, \`BlueSync-Setup.msi\`, and SHA-256 hashes.
- Run \`./build-release.ps1\` on a Windows 10 (build 19041+) or Windows 11 PC with .NET 8 SDK and Inno Setup 6 (plus optional WiX v4) to produce and verify the installers.
`,
  },
  {
    path: 'docs/ARCHITECTURE.md',
    category: 'Documentation',
    description: 'Modular MVVM architecture, layered battery provider strategy, and SQLite design.',
    content: `# BlueSync Architecture

## Layers
1. **BlueSync.Core** — Platform-independent models, universal dynamic parent-child battery engine (\`DeviceComponent\` with nullable \`BatteryPercentage\`), declarative community profile validator, automation evaluator, and SQLite schema/repository.
2. **BlueSync.App (WinUI 3)** — Native Fluent Design UI, MVVM ViewModels, \`StartupManager\`, \`H.NotifyIcon.WinUI\` \`TrayIconService\`, \`WindowsBluetoothService\`, and WMI/DeviceWatcher \`WindowsPortMonitorService\`.
3. **BlueSync.Tests** — xUnit unit tests covering nullable handling, stale readings, multi-component isolation, and invalid payloads.
`,
  },
  {
    path: 'docs/INSTALLATION.md',
    category: 'Documentation',
    description: 'System requirements, installer options, upgrade data preservation, and uninstall steps.',
    content: `# Installation Guide

## System Requirements
- Windows 10 version 2004 (Build 19041) or Windows 11 (x64 or ARM64)
- 4 GB RAM minimum (8 GB recommended)
- Bluetooth 4.0+ LE adapter or supported USB 2.4 GHz wireless receiver
- ~180 MB disk space (self-contained runtime included)

## Installing on Windows
1. Build or download \`BlueSync-Setup.exe\` (or \`BlueSync-Setup.msi\`).
2. Run the wizard and optionally enable desktop shortcut or Start with Windows.
3. User database is initialized automatically at \`%LOCALAPPDATA%\\BlueSync\\bluesync.db\` and preserved across upgrades.
`,
  },
  {
    path: 'docs/PRIVACY.md',
    category: 'Documentation',
    description: 'Privacy-first local-only policy, no telemetry, and safe community profile handling.',
    content: `# Privacy & Security

- All device history, battery trends, groups, and settings live locally in SQLite.
- Zero background telemetry, zero cloud sync required, zero hidden startup entries.
- Community compatibility profiles are strictly declarative JSON and never execute arbitrary code.
`,
  },
  {
    path: 'docs/PROJECT_STATUS.md',
    category: 'Documentation',
    description: 'Accurate build status, completed components, and remaining Windows-only steps.',
    content: `# Project Status

- Completed in web workspace:
  - Interactive BlueSync desktop studio (all 14 modules including Ports & Connections, plus Windows Kit)
  - Pure multi-component battery engine + automated unit tests passing
  - Declarative community profile security validator + tests passing
  - Complete C# WinUI 3 / SQLite / WMI Port Monitor / Tray / xUnit source kit + Inno Setup (.iss) + WiX v4 (.wxs) + PowerShell release script
- Requires Windows build host to complete:
  - Compiling WinUI 3 self-contained executable
  - Running Inno Setup (\`iscc\`) for \`BlueSync-Setup.exe\` and WiX (\`wix\`) for \`BlueSync-Setup.msi\`
  - Physical Bluetooth/USB hardware validation & clean-VM installer verification
  - Real SHA-256 checksum generation from signed/compiled binaries
`,
  },
  {
    path: 'docs/RELEASE_NOTES.md',
    category: 'Documentation',
    description: 'v1.0.0 release summary and known platform limitations.',
    content: `# Release Notes — v1.0.0

## Highlights
- Dynamic parent-child battery component engine (no limit of 3 components; nullable percentages never shown as 0%).
- Independent tracking for Left/Right/Case earbuds, multiple game controllers, keyboard/mouse pairs, and multi-speaker rigs.
- Compatibility Centre with strict declarative JSON import validator.
- Configurable startup, background monitoring, minimize-to-tray, and close-to-tray controls.

## Known Limitations
- Bluetooth RSSI is approximate proximity only, never GPS tracking.
- USB 2.4 GHz receivers (e.g., Logitech Bolt, Razer) do not expose battery over standard Bluetooth APIs; dedicated HID providers are required.
- Installer binaries must be built on Windows using the included scripts.
`,
  },
  {
    path: 'docs/TESTING.md',
    category: 'Documentation',
    description: 'Mandatory battery test matrix distinguishing automated vs physical hardware testing.',
    content: `# Testing Report

## Automated Unit Tests (Simulated Data)
1. Earbuds with three separate readings (L, R, Case) — Passed
2. Earbuds with two readings (missing case = null, never 0%) — Passed
3. Earbuds with shared single reading — Passed
4. Earbuds with no battery support (Unsupported, no low alert) — Passed
5. Multiple independent controllers (never merged) — Passed
6. Keyboard and mouse on shared USB receiver — Passed
7. Single-battery headset — Passed
8. Multi-speaker rig with 4+ components — Passed
9. Stale reading detection — Passed
10. Disconnected device keeps last known reading — Passed
11. Reconnection state restoration — Passed
12. Invalid/out-of-range readings sanitized to null — Passed

## Physical Windows Hardware Tests
- Not executed in Linux cloud container. Run on Windows 10/11 hardware before shipping public binaries.
`,
  },
];
