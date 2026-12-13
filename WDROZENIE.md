# Wdrożenie fudaliautogaz.pl

Stan: wszystko przygotowane, **nic nie jest wdrożone**. Domena `fudaliautogaz.pl` jeszcze nie istnieje.

## Rekomendacja: ten sam VPS co Automotiv Poland i AL-MA

VPS OVH `15.235.100.231` (Ubuntu, Caddy 2.11, Node 22) ma wolne zasoby (dysk 9% zajęty, ~7 GB wolnej pamięci) i wolny port `3101`. Caddy sam pobierze i będzie odnawiał certyfikat HTTPS. Koszt: tylko domena. Osobny hosting nie jest potrzebny.

Uwaga do polityki prywatności: serwer stoi w centrum danych OVHcloud w Kanadzie (Beauharnois). Polityka to opisuje (Kanada ma decyzję KE o odpowiednim poziomie ochrony). Przy przeniesieniu na inny serwer trzeba poprawić punkt 5 polityki.

## Co jest potrzebne (kolejno)

1. **Domena** `fudaliautogaz.pl`: rejestracja (decyzja i koszt po stronie właściciela; wygodnie w OVH, jak automotivpoland.pl). Abonent: właściciel warsztatu.
2. **DNS:** rekordy **A** dla `fudaliautogaz.pl` i `www.fudaliautogaz.pl` → `15.235.100.231`, bez AAAA.
3. **Caddy:** kopia `/etc/caddy/Caddyfile`, dopisanie bloku z `scripts/Caddyfile.fudali`, potem
   `sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile && sudo systemctl reload caddy`
   i sprawdzenie, że https://al-ma.pl i https://automotivpoland.pl nadal odpowiadają 200.
4. **Licznik:** instalacja usługi `fudali-licznik` (port 3101): `licznik/README.md`.
5. **Strona:** `powershell -ExecutionPolicy Bypass -File scripts\wdroz.ps1` (wysyła ostatni commit do `/var/www/fudaliautogaz`).
6. **Po wdrożeniu:** https://fudaliautogaz.pl (200, kłódka), `www` → 301, https://fudaliautogaz.pl/licznik (JSON), licznik w stopce, Lighthouse, zgłoszenie strony w Google Search Console i uzupełnienie Profilu Firmy w Google o adres strony.

## Pliki na serwer

`index.html`, `polityka-prywatnosci.html`, `favicon.svg`, `og.png`, `robots.txt`, `sitemap.xml` (lista w `scripts/wdroz.ps1`).
