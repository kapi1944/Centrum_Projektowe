# Uruchamia Centrum Projektowe jednym kliknięciem: bez konsoli, bez instalatora.
# Przy każdym starcie sprawdza, czy kod jest nowszy od zbudowanej wersji, i w razie potrzeby buduje ją ponownie.
# Adres pozostaje http://127.0.0.1:5173, bo tam są istniejące dane IndexedDB (origin ma host, port i protokół).
param([switch]$TylkoSerwer)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms

$korzen = Split-Path -Parent $PSScriptRoot
$port = 5173
$adres = "http://127.0.0.1:$port"
$dziennik = Join-Path $PSScriptRoot 'centrum.log'
$pakiet = '@centrum-projektowe/web'
$indeksBudowy = Join-Path $korzen 'apps\web\dist\index.html'

function Zapisz-Dziennik($tekst) {
  "$(Get-Date -Format 's') $tekst" | Add-Content -Path $dziennik -Encoding UTF8
}

function Pokaz-Blad($tekst) {
  Zapisz-Dziennik "BŁĄD: $tekst"
  [System.Windows.Forms.MessageBox]::Show("$tekst`n`nSzczegóły: $dziennik", 'Centrum Projektowe', 'OK', 'Error') | Out-Null
}

function Port-Nasluchuje($numer = $port) {
  # Sprawdzamy dokładnie ten adres, z którego korzysta aplikacja; inny serwer na [::1] nie zajmuje go.
  foreach ($host_ in '127.0.0.1') {
    try {
      $klient = New-Object System.Net.Sockets.TcpClient([System.Net.IPAddress]::Parse($host_).AddressFamily)
      $wynik = $klient.BeginConnect([System.Net.IPAddress]::Parse($host_), $numer, $null, $null)
      $ok = $wynik.AsyncWaitHandle.WaitOne(300) -and $klient.Connected
      $klient.Close()
      if ($ok) { return $true }
    } catch { }
  }
  return $false
}

function Uruchom-Hub {
  # Lokalny Hub czyta wyłącznie stan repozytoriów git. Jego brak nie blokuje aplikacji; powód trafia do dziennika.
  $portHuba = 3001
  if (Port-Nasluchuje $portHuba) { return }
  $startHuba = Join-Path $korzen 'apps\hub\src\start.ts'
  if (-not (Test-Path $startHuba)) { Zapisz-Dziennik 'Brak apps\hub\src\start.ts; Hub nie wystartuje.'; return }
  Zapisz-Dziennik "Start Huba na porcie $portHuba"
  Start-Process -FilePath 'node' -ArgumentList "--experimental-strip-types `"$startHuba`"" -WorkingDirectory $korzen -WindowStyle Hidden `
    -RedirectStandardOutput "$dziennik.hub.out" -RedirectStandardError "$dziennik.hub.err" | Out-Null
  $limit = (Get-Date).AddSeconds(10)
  while (-not (Port-Nasluchuje $portHuba)) {
    if ((Get-Date) -gt $limit) { Zapisz-Dziennik 'Hub nie odpowiedział w 10 s; sprawdzanie lokalnej wersji będzie niedostępne.'; return }
    Start-Sleep -Milliseconds 250
  }
}

function Uruchom-Npm($argumenty, $opis) {
  Zapisz-Dziennik "npm $argumenty ($opis)"
  $proces = Start-Process -FilePath 'npm.cmd' -ArgumentList $argumenty -WorkingDirectory $korzen `
    -WindowStyle Hidden -PassThru -RedirectStandardOutput "$dziennik.npm.out" -RedirectStandardError "$dziennik.npm.err"
  $null = $proces.Handle  # bez tego ExitCode bywa pusty (znany problem Start-Process -PassThru)
  while (-not $proces.HasExited) {
    [System.Windows.Forms.Application]::DoEvents()
    Start-Sleep -Milliseconds 150
  }
  Get-Content "$dziennik.npm.out", "$dziennik.npm.err" -Encoding UTF8 -ErrorAction SilentlyContinue | Add-Content -Path $dziennik -Encoding UTF8
  return $proces.ExitCode
}

function Budowa-Nieaktualna {
  if (-not (Test-Path $indeksBudowy)) { return $true }
  $czasBudowy = (Get-Item $indeksBudowy).LastWriteTimeUtc
  $zrodla = @(
    Join-Path $korzen 'apps\web\src'
    Join-Path $korzen 'apps\web\index.html'
    Join-Path $korzen 'apps\web\vite.config.ts'
    Join-Path $korzen 'packages'
    Join-Path $korzen 'package-lock.json'
  ) | Where-Object { Test-Path $_ }
  $najnowszy = Get-ChildItem -Path $zrodla -Recurse -File -ErrorAction SilentlyContinue |
    Where-Object { $_.FullName -notmatch '\\(node_modules|dist)\\' } |
    Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1
  return ($najnowszy -and $najnowszy.LastWriteTimeUtc -gt $czasBudowy)
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Pokaz-Blad 'Nie znaleziono Node.js. Zainstaluj Node.js 24 LTS (jednorazowo).'
  exit 1
}

# Okienko postępu zamiast konsoli.
$okno = New-Object System.Windows.Forms.Form
$okno.Text = 'Centrum Projektowe'
$okno.Size = New-Object System.Drawing.Size(380, 110)
$okno.StartPosition = 'CenterScreen'
$okno.FormBorderStyle = 'FixedToolWindow'
$okno.TopMost = $true
$etykieta = New-Object System.Windows.Forms.Label
$etykieta.Dock = 'Fill'
$etykieta.TextAlign = 'MiddleCenter'
$etykieta.Text = 'Uruchamiam…'
$okno.Controls.Add($etykieta)

function Ustaw-Stan($tekst) {
  $etykieta.Text = $tekst
  [System.Windows.Forms.Application]::DoEvents()
}

try {
  $serwerDziala = Port-Nasluchuje
  $potrzebaBudowy = Budowa-Nieaktualna

  if ($potrzebaBudowy -or -not $serwerDziala) { $okno.Show(); [System.Windows.Forms.Application]::DoEvents() }

  if (-not (Test-Path (Join-Path $korzen 'node_modules'))) {
    Ustaw-Stan 'Pierwsze uruchomienie: instaluję zależności (kilka minut)…'
    if ((Uruchom-Npm 'ci' 'instalacja') -ne 0) { throw 'Instalacja zależności (npm ci) nie powiodła się.' }
  }

  if ($potrzebaBudowy) {
    Ustaw-Stan 'Wykryto zmiany w kodzie: buduję nową wersję…'
    $kod = Uruchom-Npm "exec --workspace=$pakiet -- vite build" 'budowa'
    if ($kod -ne 0) {
      if (Test-Path $indeksBudowy) {
        Zapisz-Dziennik 'Budowa nie powiodła się, używam poprzedniej wersji.'
        [System.Windows.Forms.MessageBox]::Show("Nowa wersja nie zbudowała się. Uruchamiam poprzednią.`n`nSzczegóły: $dziennik", 'Centrum Projektowe', 'OK', 'Warning') | Out-Null
      } else {
        throw 'Budowa aplikacji nie powiodła się.'
      }
    }
  }

  if (-not (Port-Nasluchuje)) {
    Ustaw-Stan 'Startuję serwer lokalny…'
    Zapisz-Dziennik "Start serwera na porcie $port"
    Start-Process -FilePath 'npm.cmd' `
      -ArgumentList "exec --workspace=$pakiet -- vite preview --host 127.0.0.1 --port $port --strictPort" `
      -WorkingDirectory $korzen -WindowStyle Hidden `
      -RedirectStandardOutput "$dziennik.serwer.out" -RedirectStandardError "$dziennik.serwer.err" | Out-Null
    $limit = (Get-Date).AddSeconds(40)
    while (-not (Port-Nasluchuje)) {
      if ((Get-Date) -gt $limit) { throw "Serwer nie wystartował w 40 s. Port $port może być zajęty." }
      [System.Windows.Forms.Application]::DoEvents()
      Start-Sleep -Milliseconds 250
    }
  }
} catch {
  $okno.Close()
  Pokaz-Blad $_.Exception.Message
  exit 1
}

Uruchom-Hub
$okno.Close()

if ($TylkoSerwer) { exit 0 }

# Okno jak aplikacja (bez paska adresu), jeśli jest Edge; inaczej domyślna przeglądarka.
$edge = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1

if ($edge) { Start-Process -FilePath $edge -ArgumentList "--app=$adres" } else { Start-Process $adres }
