# Uruchamia Centrum Projektowe jednym kliknięciem: bez konsoli, bez instalatora.
# Przy każdym starcie sprawdza, czy kod jest nowszy od zbudowanej wersji, i w razie potrzeby buduje ją ponownie.
# Adres pozostaje http://127.0.0.1:5173, bo tam są istniejące dane IndexedDB (origin ma host, port i protokół).
# -Port i -PortHuba służą wyłącznie testom: inny port to inny origin, czyli osobna, pusta baza.
# -Cicho zastępuje okienka tekstem na stdout i w dzienniku.
param([switch]$TylkoSerwer, [switch]$Cicho, [int]$Port = 5173, [int]$PortHuba = 3001)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
. (Join-Path $PSScriptRoot 'wspolne.ps1')

$adres = "http://127.0.0.1:$Port"
$pakiet = '@centrum-projektowe/web'
$indeksBudowy = Join-Path $korzen 'apps\web\dist\index.html'

function Pokaz-Blad($tekst) {
  Pokaz-Komunikat "$tekst`n`nSzczegóły: $dziennik" 'Error'
}

function Sprawdz-Node {
  # Zwraca pełną ścieżkę node.exe albo zgłasza czytelny błąd. Zakres wersji pochodzi z package.json.
  $polecenie = Get-Command node -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $polecenie) { throw 'Nie znaleziono Node.js. Zainstaluj Node.js 24 LTS (jednorazowo) i uruchom ponownie.' }
  $zakres = (Get-Content (Join-Path $korzen 'package.json') -Raw -Encoding UTF8 | ConvertFrom-Json).engines.node
  $wersja = "$(& $polecenie.Source --version)".Trim()
  if ($zakres -match '^>=(\d+) <(\d+)$') {
    $od = [int]$Matches[1]; $do = [int]$Matches[2]
    if ($wersja -notmatch '^v(\d+)\.' -or [int]$Matches[1] -lt $od -or [int]$Matches[1] -ge $do) {
      throw "Niewłaściwa wersja Node.js: $wersja. Wymagana: $zakres. Zainstaluj Node.js $od LTS."
    }
  }
  return $polecenie.Source
}

function Zapisz-WersjeKodu {
  # Gałąź i commit pomagają ustalić, co było uruchomione. Brak gita nie blokuje startu.
  try {
    $galaz = "$(git -C $korzen rev-parse --abbrev-ref HEAD)".Trim()
    $commit = "$(git -C $korzen rev-parse --short HEAD)".Trim()
  } catch { }
  if (-not $galaz -or -not $commit) { Zapisz-Dziennik 'Kod: nie ustalono gałęzi i commita.'; return }
  Zapisz-Dziennik "Kod: gałąź $galaz, commit $commit"
  if ($galaz -ne 'main') { Zapisz-Dziennik "OSTRZEŻENIE: uruchamiana jest gałąź $galaz, a nie main." }
}

function Uruchom-Node($argumenty, $katalog, $nazwaDziennika) {
  foreach ($koncowka in 'out', 'err') { Obroc-Dziennik "$dziennik.$nazwaDziennika.$koncowka" }
  $proces = Start-Process -FilePath $node -ArgumentList $argumenty -WorkingDirectory $katalog -WindowStyle Hidden -PassThru `
    -RedirectStandardOutput "$dziennik.$nazwaDziennika.out" -RedirectStandardError "$dziennik.$nazwaDziennika.err"
  $null = $proces.Handle
  return $proces
}

function Hub-Nieaktualny($proces) {
  # Node nie przeładowuje kodu, więc Hub uruchomiony przed zmianą źródeł działa w starej wersji.
  $zrodla = (Join-Path $korzen 'apps\hub\src'), (Join-Path $korzen 'apps\hub\package.json'), (Join-Path $korzen 'skrypty\zadania.mjs')
  $najnowszy = Get-ChildItem -Path $zrodla -Recurse -File -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -notlike '*.test.ts' } |
    Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1
  return ($najnowszy -and $najnowszy.LastWriteTimeUtc -gt $proces.CreationDate.ToUniversalTime())
}

function Uruchom-Hub {
  # Lokalny Hub czyta wyłącznie stan repozytoriów git. Jego brak nie blokuje aplikacji; powód trafia do dziennika.
  if (-not (Test-Path $startHuba)) { Zapisz-Dziennik 'Brak apps\hub\src\start.ts; Hub nie wystartuje.'; return }
  if (Port-Nasluchuje $PortHuba) {
    $odpowiada = Hub-Odpowiada $PortHuba
    $wlasne = @(Wlasne-Procesy $startHuba)
    if ($odpowiada -and $wlasne -and -not ($wlasne | Where-Object { Hub-Nieaktualny $_ })) { return }
    $proces = Proces-NaPorcie $PortHuba
    if (-not (Proces-ZTegoKatalogu $proces $startHuba)) {
      if ($odpowiada) { Zapisz-Dziennik "OSTRZEŻENIE: Hub na porcie $PortHuba uruchomiono poza launcherem ($(Opis-Procesu $proces)); zostaje bez zmian." }
      else { Zapisz-Dziennik "OSTRZEŻENIE: port Huba $PortHuba zajmuje inny program ($(Opis-Procesu $proces)); sprawdzanie lokalnej wersji będzie niedostępne." }
      return
    }
    if ($odpowiada -and -not (Hub-Nieaktualny $proces)) { return }
    Zapisz-Dziennik "Restart Huba (PID $($proces.ProcessId)): $(if ($odpowiada) { 'źródła są nowsze niż proces' } else { 'brak odpowiedzi /health' })"
    Stop-Process -Id $proces.ProcessId -Force
    if (-not (Czekaj-NaZwolnieniePortu $PortHuba)) { Zapisz-Dziennik "Port $PortHuba nie zwolnił się; Hub nie wystartuje."; return }
  }
  Zapisz-Dziennik "Start Huba na porcie $PortHuba"
  $poprzedniPort = $env:PORT
  try {
    $env:PORT = $PortHuba
    $hub = Uruchom-Node "--experimental-strip-types `"$startHuba`"" $korzen 'hub'
  } finally { $env:PORT = $poprzedniPort }
  $limit = (Get-Date).AddSeconds(10)
  while (-not (Hub-Odpowiada $PortHuba)) {
    if ($hub.HasExited) { Zapisz-Dziennik "Hub zakończył pracę przy starcie (szczegóły: $dziennik.hub.err)."; return }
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
  Get-Content "$dziennik.npm.out", "$dziennik.npm.err" -Encoding UTF8 -ErrorAction SilentlyContinue |
    Add-Content -Path $dziennik -Encoding UTF8 -ErrorAction SilentlyContinue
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

# Drugie kliknięcie w trakcie startu: pierwszy launcher i tak otworzy okno, więc drugi nie ma nic do zrobienia.
if (-not $TylkoSerwer) {
  $blokadaOkna = Zajmij-Blokade "okno-$Port" 0
  if (-not $blokadaOkna) { Zapisz-Dziennik 'Trwa już uruchamianie; dodatkowe kliknięcie pominięto.'; exit 0 }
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
  if (-not $Cicho -and -not $okno.Visible) { $okno.Show() }
  [System.Windows.Forms.Application]::DoEvents()
}

try {
  # Autostart i kliknięcie mogą się zbiec: serwery, budowę i instalację obsługuje naraz tylko jeden launcher.
  $blokadaStartu = Zajmij-Blokade "start-$Port" 0
  if (-not $blokadaStartu) {
    Zapisz-Dziennik 'Czekam na zakończenie innego uruchomienia.'
    Ustaw-Stan 'Kończy się inne uruchomienie, czekam…'
    $blokadaStartu = Zajmij-Blokade "start-$Port" 900
    if (-not $blokadaStartu) { throw 'Inne uruchomienie Centrum Projektowego trwa ponad 15 minut. Uruchom ponownie komputer albo sprawdź dziennik.' }
  }

  Obroc-Dziennik $dziennik
  Zapisz-WersjeKodu
  $node = Sprawdz-Node

  # Obcy program na porcie: nie otwieramy cudzej strony, nie zabijamy go i nie zmieniamy portu (inny port = inne dane).
  $serwerDziala = Port-Nasluchuje $Port
  $wlasnySerwer = $serwerDziala -and (Strona-Centrum $Port) -and
    (Wlasne-Procesy $skryptVite | Where-Object { $_.CommandLine -match "--port $Port\b" })
  if ($serwerDziala -and -not $wlasnySerwer) {
    $proces = Proces-NaPorcie $Port
    if (-not (Proces-ZTegoKatalogu $proces $skryptVite)) {
      if (-not (Strona-Centrum $Port)) {
        throw "Port $Port zajmuje inny program: $(Opis-Procesu $proces).`nZamknij go i uruchom Centrum Projektowe ponownie. Port nie jest zmieniany, bo Twoje dane są przypisane do adresu $adres."
      }
      Zapisz-Dziennik "OSTRZEŻENIE: Centrum Projektowe na porcie $Port działa z innego katalogu ($(Opis-Procesu $proces)); wersja może różnić się od tej kopii."
    }
  }

  # Ten plik npm zapisuje na końcu instalacji; sam katalog node_modules zostaje też po instalacji przerwanej.
  $znacznikInstalacji = Join-Path $korzen 'node_modules\.package-lock.json'
  $zainstalowano = Test-Path $znacznikInstalacji
  $noweZaleznosci = $zainstalowano -and (Get-Item (Join-Path $korzen 'package-lock.json')).LastWriteTimeUtc -gt (Get-Item $znacznikInstalacji -Force).LastWriteTimeUtc
  if ($noweZaleznosci) {
    # Działające serwery blokują pliki w node_modules, więc przed npm ci zatrzymujemy własne.
    foreach ($para in @(@($Port, $skryptVite), @($PortHuba, $startHuba))) {
      $proces = Proces-NaPorcie $para[0]
      if (Proces-ZTegoKatalogu $proces $para[1]) {
        Zapisz-Dziennik "Zmiana zależności: zatrzymuję PID $($proces.ProcessId) na porcie $($para[0])."
        Stop-Process -Id $proces.ProcessId -Force
        if (-not (Czekaj-NaZwolnieniePortu $para[0])) { throw "Port $($para[0]) nie zwolnił się po zatrzymaniu serwera. Uruchom ponownie komputer i spróbuj jeszcze raz." }
        if ($para[0] -eq $Port) { $serwerDziala = $false }
      }
    }
  }
  if (-not $zainstalowano -or $noweZaleznosci) {
    Ustaw-Stan $(if ($noweZaleznosci) { 'Zmieniły się zależności: instaluję je ponownie…' } else { 'Pierwsze uruchomienie: instaluję zależności (kilka minut)…' })
    if ((Uruchom-Npm 'ci' 'instalacja') -ne 0) { throw 'Instalacja zależności (npm ci) nie powiodła się. Sprawdź połączenie z internetem i uruchom ponownie.' }
  }

  if (Budowa-Nieaktualna) {
    Ustaw-Stan 'Wykryto zmiany w kodzie: buduję nową wersję…'
    $kod = Uruchom-Npm "exec --workspace=$pakiet -- vite build" 'budowa'
    if ($kod -ne 0) {
      if (-not (Test-Path $indeksBudowy)) { throw 'Budowa aplikacji nie powiodła się, a nie ma wcześniejszej wersji do uruchomienia.' }
      $ostrzezenie = "Nowa wersja nie zbudowała się. Działa poprzednia.`n`nSzczegóły: $dziennik"
      Zapisz-Dziennik 'Budowa nie powiodła się, używam poprzedniej wersji.'
    }
  }

  if (-not $serwerDziala) {
    Ustaw-Stan 'Startuję serwer lokalny…'
    if (-not (Test-Path $skryptVite)) { throw "Brak pliku $skryptVite. Instalacja zależności jest niekompletna." }
    Zapisz-Dziennik "Start serwera na porcie $Port"
    $serwer = Uruchom-Node "`"$skryptVite`" preview --host 127.0.0.1 --port $Port --strictPort" (Join-Path $korzen 'apps\web') 'serwer'
  }
  $limit = (Get-Date).AddSeconds(40)
  while (-not (Strona-Centrum $Port)) {
    if ($serwer -and $serwer.HasExited) { throw "Serwer zakończył pracę przy starcie. Szczegóły błędu: $dziennik.serwer.err" }
    if ((Get-Date) -gt $limit) {
      if ($serwer) { $serwer.Kill() }
      throw "Serwer na porcie $Port nie odpowiedział w 40 s. Użyj Zatrzymaj.vbs i uruchom Centrum Projektowe ponownie."
    }
    [System.Windows.Forms.Application]::DoEvents()
    Start-Sleep -Milliseconds 250
  }

  try { Uruchom-Hub } catch { Zapisz-Dziennik "Hub: $($_.Exception.Message)" }
} catch {
  $blad = $_.Exception.Message
} finally {
  # Przed komunikatami, bo otwarte okienko nie może blokować zatrzymania ani następnego startu.
  $okno.Close()
  if ($blokadaStartu) { $blokadaStartu.ReleaseMutex() }
}

if ($blad) { Pokaz-Blad $blad; exit 1 }
if ($ostrzezenie) { Pokaz-Komunikat $ostrzezenie 'Warning' }

if ($TylkoSerwer) { exit 0 }

# Okno jak aplikacja (bez paska adresu), jeśli jest Edge; inaczej domyślna przeglądarka.
$edge = @(
  "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1

if ($edge) { Start-Process -FilePath $edge -ArgumentList "--app=$adres" } else { Start-Process $adres }
