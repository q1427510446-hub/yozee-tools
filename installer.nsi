Unicode True
!include "MUI2.nsh"

Name "YoZee Tools"
OutFile "dist\YoZee-Tools-Setup-0.1.0.exe"
InstallDir "$LOCALAPPDATA\Programs\YoZee Tools"
InstallDirRegKey HKCU "Software\YoZee Tools" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma

!define MUI_ABORTWARNING
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"
!insertmacro MUI_LANGUAGE "English"

Section "Install"
  SetOutPath "$INSTDIR"
  File /r "dist\win-unpacked\*.*"
  WriteRegStr HKCU "Software\YoZee Tools" "InstallDir" "$INSTDIR"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortCut "$DESKTOP\YoZee Tools.lnk" "$INSTDIR\YoZee Tools.exe"
  CreateDirectory "$SMPROGRAMS\YoZee Tools"
  CreateShortCut "$SMPROGRAMS\YoZee Tools\YoZee Tools.lnk" "$INSTDIR\YoZee Tools.exe"
  CreateShortCut "$SMPROGRAMS\YoZee Tools\Uninstall.lnk" "$INSTDIR\Uninstall.exe"
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\YoZee Tools.lnk"
  Delete "$SMPROGRAMS\YoZee Tools\YoZee Tools.lnk"
  Delete "$SMPROGRAMS\YoZee Tools\Uninstall.lnk"
  RMDir "$SMPROGRAMS\YoZee Tools"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "Software\YoZee Tools"
SectionEnd
