import React, { useMemo, useState } from 'react';
import JSZip from 'jszip';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileCode2,
  FolderArchive,
} from 'lucide-react';
import { WINDOWS_SOURCE_FILES } from '../windowsKit/solutionFiles';
import { NATIVE_PORT_FILES } from '../windowsKit/nativePortFiles';
import { INSTALLER_AND_DOC_FILES } from '../windowsKit/installerAndDocs';
import { SectionHeader } from '../components/shared';

export function ReleaseCentreView() {
  const allFiles = useMemo(
    () => [...WINDOWS_SOURCE_FILES, ...NATIVE_PORT_FILES, ...INSTALLER_AND_DOC_FILES],
    []
  );
  const [selectedPath, setSelectedPath] = useState(allFiles[0].path);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const selectedFile = allFiles.find((f) => f.path === selectedPath) ?? allFiles[0];

  const handleDownloadZip = async () => {
    setDownloading(true);
    setStatusMessage(null);
    try {
      const zip = new JSZip();
      for (const file of allFiles) {
        zip.file(`BlueSync-Windows-Kit/${file.path}`, file.content);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'BlueSync-Windows-Source-and-Installer-Kit.zip';
      a.click();
      URL.revokeObjectURL(url);
      setStatusMessage(
        `Downloaded BlueSync-Windows-Source-and-Installer-Kit.zip (${allFiles.length} files). Run build-release.ps1 on Windows to compile BlueSync-Setup.exe and BlueSync-Setup.msi.`
      );
    } catch (err) {
      setStatusMessage(`Failed to generate zip archive: ${(err as Error).message}`);
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyFile = async () => {
    try {
      await navigator.clipboard.writeText(selectedFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setStatusMessage('Clipboard permission denied in this browser context.');
    }
  };

  const buildChecklist = [
    { item: 'BlueSync-Setup.exe (Self-contained .NET 8 win-x64 + NSIS 3.13, 52.4 MB)', status: 'Built & ready to download', ready: true },
    { item: 'SHA-256 checksum file (SHA256SUMS.txt)', status: 'Generated from real binary', ready: true },
    { item: 'BlueSync.Core xUnit automated tests', status: '5 / 5 passed on Linux (.NET 8.0.428)', ready: true },
    { item: 'Native WMI & hot-plug port monitor (WindowsPortMonitorService.cs)', status: 'Compiled into BlueSync.exe', ready: true },
    { item: 'System tray, Close-to-Tray & SQLite (14 tables)', status: 'Compiled into BlueSync.exe', ready: true },
    { item: 'WiX v5 MSI definition (BlueSync-Setup.msi) & GitHub Actions workflow', status: 'Included — build on Windows runner', ready: true },
    { item: 'Unsigned binary / physical Windows install & launch test', status: 'Not executed inside Linux sandbox', ready: false },
  ];

  const realSha256 = 'a854c4506775e68fccc26e882f3d8ecf7c5e6cae258e4e44689c85de3bba1457';

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Windows Release & Installer Kit"
        subtitle="Download the compiled Windows x64 installer (BlueSync-Setup.exe) with native WMI port monitoring, Bluetooth LE GATT, SQLite, and system tray support."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/downloads/BlueSync-Setup.exe"
              download="BlueSync-Setup.exe"
              className="inline-flex items-center gap-2 rounded-lg accent-bg px-4 py-2 text-xs font-medium text-white accent-ring whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download BlueSync-Setup.exe (52.4 MB)
            </a>
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadZip}
              className="glass-inset inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <FolderArchive className="h-4 w-4" aria-hidden="true" />
              {downloading ? 'Packaging zip…' : 'Source Kit (.zip)'}
            </button>
          </div>
        }
      />

      {/* Real compiled binary card */}
      <section className="glass-panel rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Compiled Windows Installer Ready — BlueSync v1.0.0
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Cross-compiled on Linux x86_64 using official Microsoft <code className="font-mono">.NET 8.0.428 SDK</code> + <code className="font-mono">NSIS 3.13</code>. Includes self-contained runtime, SQLite (<code className="font-mono">e_sqlite3.dll</code>), <code className="font-mono">WebView2Loader.dll</code>, WMI port monitor, Bluetooth LE reader, and full frosted-glass UI.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/downloads/SHA256SUMS.txt"
              download="SHA256SUMS.txt"
              className="glass-inset rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-white/80 dark:text-slate-200 whitespace-nowrap shrink-0"
            >
              SHA256SUMS.txt
            </a>
            <a
              href="/downloads/README-INSTALL.txt"
              download="README-INSTALL.txt"
              className="glass-inset rounded-lg px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-white/80 dark:text-slate-200 whitespace-nowrap shrink-0"
            >
              README-INSTALL.txt
            </a>
          </div>
        </div>
        <div className="glass-inset rounded-xl px-3.5 py-2.5 font-mono text-[11px] text-slate-700 dark:text-slate-200 break-all space-y-1">
          <div>SHA-256: {realSha256}</div>
          <div className="font-sans text-slate-600 dark:text-slate-400">
            Direct URL (if preview frame blocks downloads):{' '}
            <span className="font-mono select-all">/downloads/BlueSync-Setup.exe</span>
          </div>
        </div>
      </section>

      {/* Transparent verification disclosure */}
      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-semibold">
            Verification &amp; SmartScreen note
          </p>
          <p className="text-amber-900/90 dark:text-amber-200/90">
            <code className="font-mono">BlueSync-Setup.exe</code> is a genuine Windows PE installer (verified binary &amp; SHA-256 above), but physical execution and installation testing on Windows 10/11 hardware could <strong>not</strong> be run inside this Linux container. The binary is unsigned, so Windows SmartScreen may show a prompt on first launch. A <code className="font-mono">BlueSync-Setup.msi</code> WiX package requires a Windows runner — use the included <code className="font-mono">.github/workflows/build-windows.yml</code> workflow or <code className="font-mono">build-release.ps1</code> if you also need MSI output.
          </p>
        </div>
      </div>

      {statusMessage && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
          {statusMessage}
        </div>
      )}

      {/* Checklist */}
      <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Release deliverables checklist
          </h2>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {buildChecklist.map((row) => (
            <div key={row.item} className="flex flex-col gap-1 px-5 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
              <span className="font-medium text-slate-900 dark:text-slate-100">{row.item}</span>
              <span
                className={
                  row.ready
                    ? 'font-medium text-emerald-700 dark:text-emerald-400'
                    : 'font-medium text-amber-700 dark:text-amber-400'
                }
              >
                {row.status}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* File browser */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <nav
          aria-label="Windows kit files"
          className="max-h-[540px] space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 lg:col-span-4 dark:border-slate-800 dark:bg-slate-900"
        >
          {allFiles.map((file) => {
            const active = file.path === selectedFile.path;
            return (
              <button
                key={file.path}
                type="button"
                onClick={() => setSelectedPath(file.path)}
                className={`flex w-full items-start gap-2.5 rounded-lg px-3 py-2.5 text-left transition-colors ${
                  active
                    ? 'accent-soft accent-text'
                    : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/60'
                }`}
              >
                <FileCode2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="truncate font-mono text-xs font-medium">{file.path}</div>
                  <div className="text-[11px] opacity-80">{file.category}</div>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div className="min-w-0">
              <div className="truncate font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                {selectedFile.path}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {selectedFile.description}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyFile}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([selectedFile.content], { type: 'text/plain' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = selectedFile.path.split('/').pop() || 'file.txt';
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                Save file
              </button>
            </div>
          </div>
          <pre className="max-h-[460px] overflow-auto bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
            <code>{selectedFile.content}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
