Target amd64-unicode
!include "MUI2.nsh"
!include "x64.nsh"
Name "KeyRemapper"
OutFile "../outputs/KeyRemapper-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\KeyRemapper"
RequestExecutionLevel user
SetCompressor zlib
Icon "../assets/icon.ico"
UninstallIcon "../assets/icon.ico"
VIProductVersion "1.2.3.0"
VIAddVersionKey "ProductName" "KeyRemapper"
VIAddVersionKey "FileDescription" "KeyRemapper for Windows x64"
VIAddVersionKey "FileVersion" "1.2.3"
VIAddVersionKey "ProductVersion" "1.2.3"
VIAddVersionKey "LegalCopyright" "KeyRemapper contributors"
!define MUI_ICON "../assets/icon.ico"
!define MUI_UNICON "../assets/icon.ico"
!define MUI_WELCOMEPAGE_TEXT "Install KeyRemapper for your Windows account. Close any running copy before continuing.$\r$\n$\r$\nYour profiles stay on this PC. No drivers will be installed."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\KeyRemapper"
Function .onInit
 ${IfNot} ${RunningX64}
 MessageBox MB_OK "KeyRemapper requires 64-bit Windows."
 Abort
 ${EndIf}
FunctionEnd
Section
 SetShellVarContext current
 SetOutPath "$INSTDIR"
 File /r "../outputs/win-unpacked/*"
 WriteUninstaller "$INSTDIR\Uninstall.exe"
 CreateShortcut "$SMPROGRAMS\KeyRemapper.lnk" "$INSTDIR\KeyRemapper.exe"
 CreateShortcut "$DESKTOP\KeyRemapper.lnk" "$INSTDIR\KeyRemapper.exe"
 WriteRegStr HKCU "${UNKEY}" "DisplayName" "KeyRemapper"
 WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "1.2.3"
 WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\KeyRemapper.exe"
 WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd
Section "Uninstall"
 SetShellVarContext current
 Delete "$SMPROGRAMS\KeyRemapper.lnk"
 Delete "$DESKTOP\KeyRemapper.lnk"
 DeleteRegKey HKCU "${UNKEY}"
 DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "KeyRemapper"
 !include "remove-generated.nsh"
 Delete "$INSTDIR\Uninstall.exe"
 RMDir "$INSTDIR"
SectionEnd
