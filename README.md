# Fudali Auto Gaz – strona warsztatu

Strona jednoplikowa (fudaliautogaz.pl), czarno-biała, z elementami 3D bez zewnętrznych bibliotek i czcionek (działa offline).

## Pliki do wgrania na serwer
- `index.html` – cała strona (CSS, JS i logo SVG w środku)
- `favicon.svg` – ikona karty
- `og.png` – obrazek podglądu linku (Facebook, Messenger, WhatsApp)
- `robots.txt`, `sitemap.xml`

Pozostałe pliki (`fudali-logo*.svg`, `podglad.png`, `podglad.cmd`, `zrzuty/`, `README.md`) nie są potrzebne na serwerze.

## Podgląd lokalny
Dwuklik `podglad.cmd` (wymaga Pythona) – otwiera http://localhost:3200 w osobnym oknie.

## Testy (Google Chrome)
Zrzuty w `zrzuty/`: 320, 390, 820, 1440 px, z animacjami i z `prefers-reduced-motion`. Lighthouse mobile: wydajność 98, dostępność 100, dobre praktyki 100, SEO 100.
