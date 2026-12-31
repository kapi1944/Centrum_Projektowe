# Wspólne funkcje launchera i zatrzymywania. Plik jest dołączany przez uruchom-centrum.ps1 i zatrzymaj-centrum.ps1.

$korzen = Split-Path -Parent $PSScriptRoot
$dziennik = Join-Path $PSScriptRoot 'centrum.log'
$skryptVite = Join-Path $korzen 'node_modules\vite\bin\vite.js'
$startHuba = Join-Path $korzen 'apps\hub\src\start.ts'

function Zapisz-Dziennik($tekst) {
  # Drugi launcher może w tej samej chwili pisać do pliku; sam dziennik nigdy nie przerywa startu.
  foreach ($proba in 1..5) {
    try { "$(Get-Date -Format 's') [$PID] $tekst" | Add-Content -Path $dziennik -Encoding UTF8 -ErrorAction Stop; return }
    catch { Start-Sleep -Milliseconds 60 }
  }
}

function Obroc-Dziennik($plik, $limitBajtow = 1MB) {
  # Zostaje jedna poprzednia część (.1). Plik otwarty przez działający serwer pomijamy do następnego startu.
  try {
    if ((Test-Path $plik) -and (Get-Item $plik).Length -gt $limitBajtow) { Move-Item $plik "$plik.1" -Force -ErrorAction Stop }
  } catch { }
}

function Pokaz-Komunikat($tekst, $ikona = 'Information') {
  # -Cicho zastępuje okienko tekstem na stdout, więc testy nie czekają na kliknięcie.
  Zapisz-Dziennik "${ikona}: $($tekst -replace '\s*\r?\n\s*', ' ')"
  if ($Cicho) { [Console]::Out.WriteLine("${ikona}: $tekst"); return }
  [System.Windows.Forms.MessageBox]::Show($tekst, 'Centrum Projektowe', 'OK', $ikona) | Out-Null
}

function Zajmij-Blokade($nazwa, $sekundy) {
  # Zwraca mutex albo $null, gdy trzyma go inny proces. Po zabitym procesie system oddaje mutex z wyjątkiem.
  $blokada = New-Object System.Threading.Mutex($false, "Local\CentrumProjektowe-$nazwa")
  try { $zajeta = $blokada.WaitOne([TimeSpan]::FromSeconds($sekundy)) }
  catch [System.Threading.AbandonedMutexException] { $zajeta = $true }
  if ($zajeta) { return $blokada }
  $blokada.Dispose()
  return $null
}

function Port-Nasluchuje($numer) {
  # Sprawdzamy dokładnie ten adres, z którego korzysta aplikacja; inny serwer na [::1] nie zajmuje go.
  $klient = New-Object System.Net.Sockets.TcpClient
  try {
    $wynik = $klient.BeginConnect([System.Net.IPAddress]::Loopback, $numer, $null, $null)
    return ($wynik.AsyncWaitHandle.WaitOne(300) -and $klient.Connected)
  } catch { return $false } finally { $klient.Close() }
}

function Czekaj-NaZwolnieniePortu($numer) {
  foreach ($proba in 1..20) {
    if (-not (Port-Nasluchuje $numer)) { return $true }
    Start-Sleep -Milliseconds 250
  }
  return $false
}

function Pobierz-Tresc($url) {
  # Pusty wynik oznacza brak poprawnej odpowiedzi HTTP. Bez proxy, bo adres jest zawsze lokalny.
  try {
    $zadanie = [System.Net.WebRequest]::Create($url)
    $zadanie.Proxy = $null
    $zadanie.Timeout = 3000
    $zadanie.ReadWriteTimeout = 3000
    $odpowiedz = $zadanie.GetResponse()
    try {
      $czytnik = New-Object System.IO.StreamReader($odpowiedz.GetResponseStream(), [System.Text.Encoding]::UTF8)
      $bufor = New-Object char[] 65536
      return (New-Object string($bufor, 0, $czytnik.ReadBlock($bufor, 0, $bufor.Length)))
    } finally { $odpowiedz.Close() }
  } catch { return '' }
}

function Strona-Centrum($numer) {
  return (Pobierz-Tresc "http://127.0.0.1:$numer/") -match '<title>\s*Centrum Projektowe\s*</title>'
}

function Hub-Odpowiada($numer) {
  try { $stan = Pobierz-Tresc "http://127.0.0.1:$numer/health" | ConvertFrom-Json } catch { return $false }
  return [bool]($stan -and $stan.status -eq 'ok' -and $stan.version -and $stan.timestamp)
}

function Proces-NaPorcie($numer) {
  # Proces, który odbiera połączenia na 127.0.0.1:$numer (także przez 0.0.0.0 lub ::), albo $null.
  $kolejnosc = '127.0.0.1', '0.0.0.0', '::'
  # Bez filtra -State Listen: część wydań Windows 11 (np. 26300) zwraca dla nasłuchu stan 0. Nasłuch poznajemy po porcie zdalnym 0.
  $gniazdo = Get-NetTCPConnection -LocalPort $numer -ErrorAction SilentlyContinue |
    Where-Object { $_.RemotePort -eq 0 -and $kolejnosc -contains $_.LocalAddress } |
    Sort-Object { $kolejnosc.IndexOf($_.LocalAddress) } | Select-Object -First 1
  if (-not $gniazdo) { return $null }
  return Get-CimInstance Win32_Process -Filter "ProcessId=$($gniazdo.OwningProcess)" -ErrorAction SilentlyContinue
}

function Opis-Procesu($proces) {
  if (-not $proces) { return 'nieustalony proces' }
  return "$($proces.Name), PID $($proces.ProcessId)"
}

function Proces-ZTegoKatalogu($proces, $skrypt) {
  # Własny jest tylko node.exe z pełną ścieżką skryptu z tego katalogu; worktree i inne kopie są obce.
  if (-not $proces -or $proces.Name -ne 'node.exe' -or -not $proces.CommandLine) { return $false }
  $polecenie = ($proces.CommandLine -replace '/', '\' -replace '\\+', '\').Replace('\.bin\..\', '\')
  return $polecenie.IndexOf($skrypt, [StringComparison]::OrdinalIgnoreCase) -ge 0
}

function Wlasne-Procesy($skrypt) {
  # Szybsze niż ustalanie właściciela portu, więc wystarcza przy zwykłym ponownym starcie. Nie służy do zatrzymywania.
  return Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue |
    Where-Object { Proces-ZTegoKatalogu $_ $skrypt }
}
