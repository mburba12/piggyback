; Piggyback Demo — per-user Windows installer (no admin rights needed).
; Built by installer/build.mjs:  ISCC /DStage=<stage dir> /DOutDir=<dist dir> /DAppVersion=<version>

#ifndef AppVersion
  #define AppVersion "0.1.0"
#endif

[Setup]
AppId={{7B1E4F7C-3D7A-4C1E-9C5B-2A6F8D10B0C1}
AppName=Piggyback Demo
AppVersion={#AppVersion}
AppPublisher=Piggyback
DefaultDirName={localappdata}\Programs\Piggyback Demo
DefaultGroupName=Piggyback Demo
DisableProgramGroupPage=yes
DisableDirPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir={#OutDir}
OutputBaseFilename=Piggyback-Demo-Setup
SetupIconFile={#Stage}\piggyback.ico
UninstallDisplayIcon={app}\piggyback.ico
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern

[Tasks]
Name: "desktopicon"; Description: "Create a desktop shortcut"; GroupDescription: "Shortcuts:"

[Files]
Source: "{#Stage}\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{group}\Piggyback Demo"; Filename: "{app}\node.exe"; Parameters: """{app}\app\launcher.mjs"""; WorkingDir: "{app}\app"; IconFilename: "{app}\piggyback.ico"
Name: "{group}\Reset Piggyback demo data"; Filename: "{app}\node.exe"; Parameters: """{app}\app\launcher.mjs"" --reset"; WorkingDir: "{app}\app"; IconFilename: "{app}\piggyback.ico"
Name: "{group}\Uninstall Piggyback Demo"; Filename: "{uninstallexe}"
Name: "{userdesktop}\Piggyback Demo"; Filename: "{app}\node.exe"; Parameters: """{app}\app\launcher.mjs"""; WorkingDir: "{app}\app"; IconFilename: "{app}\piggyback.ico"; Tasks: desktopicon

[Run]
Filename: "{app}\node.exe"; Parameters: """{app}\app\launcher.mjs"""; WorkingDir: "{app}\app"; Description: "Start the Piggyback demo now"; Flags: postinstall nowait skipifsilent

[UninstallDelete]
Type: filesandordirs; Name: "{localappdata}\Piggyback Demo"
