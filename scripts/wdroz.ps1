# Wgrywa stronę Fudali Auto Gaz na serwer VPS (https://fudaliautogaz.pl).
# Wysyła OSTATNI COMMIT bieżącej gałęzi, nie niezapisane zmiany.
# Wcześniej jednorazowo: domena, DNS, blok w Caddyfile i usługa licznika (WDROZENIE.md).
# Użycie (w folderze repozytorium):
#   powershell -ExecutionPolicy Bypass -File scripts\wdroz.ps1
$ErrorActionPreference = 'Stop'

$Serwer = 'ubuntu@15.235.100.231'
$Klucz  = Join-Path $HOME '.ssh\automotiv_vps'
$Pliki  = @('index.html', 'polityka-prywatnosci.html', 'favicon.svg', 'og.png', 'robots.txt', 'sitemap.xml')

Set-Location (Split-Path $PSScriptRoot -Parent)
if (git status --porcelain) { Write-Warning 'Masz niezapisane zmiany: wgrywam ostatni commit, bez nich.' }
$commit = git rev-parse --short HEAD
$paczka = Join-Path $env:TEMP "fudaliautogaz-$commit.tar"

git archive --format=tar -o $paczka HEAD @Pliki
if ($LASTEXITCODE -ne 0) { throw 'git archive nie powiódł się' }

scp -q -i $Klucz $paczka "${Serwer}:/tmp/fudaliautogaz.tar"
if ($LASTEXITCODE -ne 0) { throw 'scp nie powiódł się' }

# Na serwerze: rozpakuj do nowego katalogu, właściciel root, prawa 755/644, podmień katalog.
$zdalnie = @'
set -e
D=/var/www/fudaliautogaz
sudo rm -rf $D.nowy && sudo install -d -m 755 $D.nowy
sudo tar -xf /tmp/fudaliautogaz.tar -C $D.nowy --no-same-owner
sudo chown -R root:root $D.nowy
sudo find $D.nowy -type d -exec chmod 755 {} + && sudo find $D.nowy -type f -exec chmod 644 {} +
sudo rm -rf $D.stary; [ -d $D ] && sudo mv $D $D.stary; sudo mv $D.nowy $D; sudo rm -rf $D.stary
rm -f /tmp/fudaliautogaz.tar
ls -l $D
'@
ssh -i $Klucz $Serwer ($zdalnie -replace "`r", '')
if ($LASTEXITCODE -ne 0) { throw 'Wgrywanie na serwerze nie powiodło się' }
Remove-Item $paczka

try {
  $r = Invoke-WebRequest -UseBasicParsing -Uri 'https://fudaliautogaz.pl/' -TimeoutSec 20
  Write-Host "Gotowe: commit $commit, https://fudaliautogaz.pl odpowiada $($r.StatusCode)."
} catch {
  Write-Warning "Pliki wgrane (commit $commit), ale https://fudaliautogaz.pl nie odpowiada: $($_.Exception.Message). Sprawdź DNS i certyfikat."
}
