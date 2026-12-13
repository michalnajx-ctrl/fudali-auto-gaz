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
