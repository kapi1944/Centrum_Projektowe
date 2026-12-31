# Zatrzymuje serwer aplikacji i Hub uruchomione z tego katalogu. Danych nie usuwa: są w przeglądarce (IndexedDB).
# Proces jest zatrzymywany tylko wtedy, gdy zajmuje port Centrum i jest node.exe ze skryptem z tego repozytorium.
param([switch]$Cicho, [int]$Port = 5173, [int]$PortHuba = 3001)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
. (Join-Path $PSScriptRoot 'wspolne.ps1')

function Zatrzymaj-NaPorcie($nazwa, $numer, $skrypt) {
  $proces = Proces-NaPorcie $numer
  if (-not $proces) {
    if (Port-Nasluchuje $numer) { return "${nazwa}: port $numer zajmuje nieustalony proces, pozostawiony bez zmian." }
    return "${nazwa}: nie działa."
  }
  if (-not (Proces-ZTegoKatalogu $proces $skrypt)) {
    return "${nazwa}: port $numer zajmuje inny program ($(Opis-Procesu $proces)), pozostawiony bez zmian."
  }
  try { Stop-Process -Id $proces.ProcessId -Force } catch { $script:niepowodzenie = $true; return "${nazwa}: nie udało się zatrzymać PID $($proces.ProcessId): $($_.Exception.Message)" }
  if (-not (Czekaj-NaZwolnieniePortu $numer)) { $script:niepowodzenie = $true; return "${nazwa}: PID $($proces.ProcessId) zakończono, ale port $numer nadal jest zajęty." }
  return "${nazwa}: zatrzymano (PID $($proces.ProcessId))."
}

$niepowodzenie = $false
$blokadaStartu = Zajmij-Blokade "start-$Port" 15
if (-not $blokadaStartu) {
  Pokaz-Komunikat 'Trwa uruchamianie Centrum Projektowego. Poczekaj na jego zakończenie i spróbuj ponownie.' 'Warning'
  exit 1
}
try {
  $wyniki = @(
    Zatrzymaj-NaPorcie 'Aplikacja' $Port $skryptVite
    Zatrzymaj-NaPorcie 'Hub' $PortHuba $startHuba
  )
} catch {
  $niepowodzenie = $true
  $wyniki = @("Zatrzymywanie przerwane: $($_.Exception.Message)")
} finally { $blokadaStartu.ReleaseMutex() }

Pokaz-Komunikat (($wyniki + 'Dane projektów pozostają nienaruszone.') -join "`n") $(if ($niepowodzenie) { 'Error' } else { 'Information' })
exit $(if ($niepowodzenie) { 1 } else { 0 })
