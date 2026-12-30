; BlueSync Windows Desktop Installer (NSIS 3.13)
; Builds a complete self-contained Windows x64 installer: BlueSync-Setup.exe
Unicode true

!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "x64.nsh"

!define APP_NAME "BlueSync"
!define APP_PUBLISHER "BlueSync"
!define APP_VERSION "1.0.0"
!define APP_EXE "BlueSync.exe"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\BlueSync"
!define RUN_KEY "Software\Microsoft\Windows\CurrentVersion\Run"

Name "${APP_NAME} ${APP_VERSION}"
OutFile "..\release\BlueSync-Setup.exe"
InstallDir "$PROGRAMFILES64\${APP_NAME}"
InstallDirRegKey HKLM "${UNINSTALL_KEY}" "InstallLocation"
RequestExecutionLevel admin
SetCompressor /SOLID lzma

!define MUI_ABORTWARNING
!define MUI_ICON "..\src\BlueSync.Desktop\assets\bluesync.ico"
!define MUI_UNICON "..\src\BlueSync.Desktop\assets\bluesync.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP_EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Launch BlueSync now"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"

Section "BlueSync Desktop App (required)" SecMain
  SectionIn RO

  ; Close any running instance cleanly before upgrading files
  nsExec::Exec 'taskkill /IM ${APP_EXE} /F'

  SetOutPath "$INSTDIR"
  File /r /x *.pdb "..\publish\win-x64\*.*"

  ; Start Menu shortcuts
  CreateDirectory "$SMPROGRAMS\${APP_NAME}"
  CreateShortcut "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\assets\bluesync.ico" 0
  CreateShortcut "$SMPROGRAMS\${APP_NAME}\Uninstall ${APP_NAME}.lnk" "$INSTDIR\Uninstall.exe" "" "$INSTDIR\assets\bluesync.ico" 0

  ; Write uninstaller and Windows Add/Remove Programs metadata
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  WriteRegStr HKLM "${UNINSTALL_KEY}" "DisplayName" "${APP_NAME}"
  WriteRegStr HKLM "${UNINSTALL_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKLM "${UNINSTALL_KEY}" "Publisher" "${APP_PUBLISHER}"
  WriteRegStr HKLM "${UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\assets\bluesync.ico"
  WriteRegStr HKLM "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKLM "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKLM "${UNINSTALL_KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKLM "${UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKLM "${UNINSTALL_KEY}" "NoRepair" 1
SectionEnd

Section /o "Create Desktop Shortcut" SecDesktop
  CreateShortcut "$DESKTOP\${APP_NAME}.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\assets\bluesync.ico" 0
SectionEnd

Section /o "Start BlueSync when Windows starts (minimized to tray)" SecStartup
  ; Strictly opt-in — never added automatically unless user checks this box
  WriteRegStr HKCU "${RUN_KEY}" "${APP_NAME}" '"$INSTDIR\${APP_EXE}" --minimized'
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecMain} "Installs the self-contained BlueSync desktop app, local SQLite engine, Bluetooth & laptop port monitor, and Start Menu shortcuts. User data in LocalAppData is preserved during upgrades."
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesktop} "Places a BlueSync shortcut on your Windows desktop."
  !insertmacro MUI_DESCRIPTION_TEXT ${SecStartup} "Launches BlueSync minimized to the Windows system tray when you sign in."
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "BlueSync requires 64-bit Windows 10 (build 19041+) or Windows 11."
    Abort
  ${EndIf}
FunctionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /IM ${APP_EXE} /F'

  ; Remove shortcuts and registry entries
  Delete "$DESKTOP\${APP_NAME}.lnk"
  Delete "$SMPROGRAMS\${APP_NAME}\${APP_NAME}.lnk"
  Delete "$SMPROGRAMS\${APP_NAME}\Uninstall ${APP_NAME}.lnk"
  RMDir "$SMPROGRAMS\${APP_NAME}"
  DeleteRegValue HKCU "${RUN_KEY}" "${APP_NAME}"
  DeleteRegKey HKLM "${UNINSTALL_KEY}"

  ; Remove application files
  RMDir /r "$INSTDIR"

  ; Preserve user data unless user explicitly requests removal
  MessageBox MB_YESNO|MB_ICONQUESTION "Remove saved BlueSync settings, device history, and local SQLite database from %LOCALAPPDATA%\BlueSync?" IDNO KeepData
  RMDir /r "$LOCALAPPDATA\BlueSync"
  KeepData:
SectionEnd
