# Fudali Auto Gaz – strona warsztatu

Strona warsztatu instalacji LPG w Szczecinku (docelowo https://fudaliautogaz.pl), czarno-biała, z elementami 3D bez zewnętrznych bibliotek i czcionek.

## Pliki na serwer
- `index.html` – strona główna (CSS, JS i logo SVG w środku)
- `polityka-prywatnosci.html` – polityka prywatności (prostym językiem)
- `favicon.svg`, `og.png` (podgląd linku), `robots.txt`, `sitemap.xml`

Licznik wyświetleń (usługa Node na serwerze): `licznik/` i [`licznik/README.md`](licznik/README.md).
Wdrożenie (domena, DNS, Caddy, licznik, wgrywanie): [`WDROZENIE.md`](WDROZENIE.md), skrypt `scripts/wdroz.ps1`.

## Podgląd lokalny
Dwuklik `podglad.cmd` albo `node scripts/podglad.js` → http://localhost:3200 (strona + działający licznik; dane licznika w pliku tymczasowym, nie w repozytorium).

## Testy
- `node --test licznik/` – licznik (granice miesiąca, zerowanie, limity, ochrona).
- Chrome (headless, osobny profil): 360, 390, 820, 1440 px, z animacjami i z `prefers-reduced-motion`, dotyk; zrzuty w `zrzuty/` (`v2-*` po zmianach 3D i licznika).
- Lighthouse mobile: strona główna 99/100/100/100, polityka 100/100/100/100.

## Przeniesienie na hosting WWW OVH (przygotowane)

Docelowo strona ma działać na własnym hostingu WWW OVH (Apache + PHP), nie na VPS. W repozytorium są już pliki pod hosting:

- `.htaccess`: HTTPS, `www` → 301 na adres bez www, czyste adresy, nagłówki, cache, `/licznik` i `/licznik/hit` → `licznik.php`.
- `licznik.php`: licznik wyświetleń w miesiącu (zamiennik usługi Node z `licznik/`; tylko liczba, bez danych osobowych; obcy Origin = 403; boty i headless nie są liczone; 20 zliczeń z IP na godzinę). Dane leżą poza katalogiem strony (`~/licznik-<katalog>`), zapasowo w `licznik-dane/` (zablokowane w `.htaccess`).
- `scripts/wdroz-ovh.py`: wgrywa pliki przez SFTP (hosting nie ma FTPS): `OVH_SFTP_USER` i `OVH_SFTP_PASSWORD` w zmiennych środowiskowych, `python scripts/wdroz-ovh.py --host ssh.clusterNNN.hosting.ovh.net --katalog www`.

Do czasu przepięcia DNS strona dalej działa na VPS (Caddy + usługa Node `licznik/`). Przed przepięciem DNS trzeba skopiować aktualny `licznik.json` z VPS do katalogu danych na hostingu. Hosting darmowy `hosting-free-100m` jest przypisany na stałe do jednej domeny, więc ta strona wymaga własnego hostingu (np. Perso).
