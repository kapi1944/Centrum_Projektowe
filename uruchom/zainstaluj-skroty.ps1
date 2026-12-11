# Jednorazowo: tworzy skrót "Centrum Projektowe" na Pulpicie.
# Z przełącznikiem -Autostart dodatkowo uruchamia serwer po zalogowaniu, więc skrót otwiera się od razu.
param([switch]$Autostart)

$katalog = $PSScriptRoot
$vbs = Join-Path $katalog 'Centrum.vbs'
$powloka = New-Object -ComObject WScript.Shell

function Nowy-Skrot($sciezka, $argument) {
  $skrot = $powloka.CreateShortcut($sciezka)
  $skrot.TargetPath = "$env:WINDIR\System32\wscript.exe"
  $skrot.Arguments = $argument
  $skrot.WorkingDirectory = $katalog
  $skrot.IconLocation = "$env:WINDIR\System32\shell32.dll,13"
  $skrot.Description = 'Centrum Projektowe'
  $skrot.Save()
}

$pulpit = [Environment]::GetFolderPath('Desktop')
Nowy-Skrot (Join-Path $pulpit 'Centrum Projektowe.lnk') "`"$vbs`""
Write-Output "Skrót na Pulpicie: $pulpit\Centrum Projektowe.lnk"

if ($Autostart) {
  $start = [Environment]::GetFolderPath('Startup')
  Nowy-Skrot (Join-Path $start 'Centrum Projektowe (serwer).lnk') "`"$vbs`" -TylkoSerwer"
  Write-Output "Autostart serwera: $start"
}
