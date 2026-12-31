# Jednorazowo: tworzy skrót "Centrum Projektowe" na Pulpicie i "Zatrzymaj Centrum Projektowe" w menu Start.
# Z przełącznikiem -Autostart dodatkowo uruchamia serwer po zalogowaniu, więc skrót otwiera się od razu.
# -KatalogDocelowy służy testom: skróty trafiają do podfolderów tego katalogu zamiast do prawdziwych miejsc.
param([switch]$Autostart, [string]$KatalogDocelowy)

$ErrorActionPreference = 'Stop'
$katalog = $PSScriptRoot
$powloka = New-Object -ComObject WScript.Shell

function Miejsce($folderSystemowy, $podfolder) {
  if (-not $KatalogDocelowy) { return [Environment]::GetFolderPath($folderSystemowy) }
  return (New-Item -ItemType Directory -Force (Join-Path $KatalogDocelowy $podfolder)).FullName
}

function Nowy-Skrot($sciezka, $skrypt, $argument, $ikona, $opis) {
  $skrot = $powloka.CreateShortcut($sciezka)
  $skrot.TargetPath = "$env:WINDIR\System32\wscript.exe"
  $skrot.Arguments = "`"$(Join-Path $katalog $skrypt)`"$argument"
  $skrot.WorkingDirectory = $katalog
  $skrot.IconLocation = "$env:WINDIR\System32\shell32.dll,$ikona"
  $skrot.Description = $opis
  $skrot.Save()
  Write-Output "${opis}: $sciezka"
}

Nowy-Skrot (Join-Path (Miejsce 'Desktop' 'Pulpit') 'Centrum Projektowe.lnk') 'Centrum.vbs' '' 13 'Centrum Projektowe'
Nowy-Skrot (Join-Path (Miejsce 'Programs' 'MenuStart') 'Zatrzymaj Centrum Projektowe.lnk') 'Zatrzymaj.vbs' '' 27 'Zatrzymaj Centrum Projektowe'

if ($Autostart) {
  Nowy-Skrot (Join-Path (Miejsce 'Startup' 'Autostart') 'Centrum Projektowe (serwer).lnk') 'Centrum.vbs' ' -TylkoSerwer' 13 'Centrum Projektowe (serwer)'
}
