# Licznik wyświetleń (fudaliautogaz.pl)

Mała usługa w Node.js (bez zależności), która liczy wyświetlenia strony w bieżącym miesiącu (strefa Europe/Warsaw). W stopce: „Wyświetleń strony w tym miesiącu: N”. Wzór: licznik automotivpoland.pl; front jak w al-ma.pl i alvema.pl (jedno `POST` na wyświetlenie, bez ciasteczek i bez local/sessionStorage).

- **Prywatność:** na dysku tylko `{"month":"RRRR-MM","count":N}`. Adres IP jest trzymany wyłącznie w pamięci (limit 20 zliczeń na IP na godzinę), sprzątany co 5 minut po wygaśnięciu okna.
- **Zerowanie:** 1. dnia miesiąca o 00:00 czasu polskiego, bez crona: pierwsze żądanie w nowym miesiącu (także `GET`) widzi nowy klucz `RRRR-MM` i zwraca 0.
- **Front:** gdy usługa nie odpowiada (plik otwarty z dysku, brak backendu), licznik jest ukryty.

| Żądanie | Działanie |
|---|---|
| `POST /licznik/hit` | zwiększa licznik, zwraca `{"month":"2026-12","count":N}` |
| `GET /licznik` | aktualna wartość bez zwiększania |

Ochrona: `POST` tylko z `Origin` strony (inaczej 403, bez nagłówków CORS), automaty (User-Agent) i nadmiar z jednego IP nie są liczone, odczyt najwyżej 120/min/IP (429), treść najwyżej 1 KB (413), zapis atomowy, uszkodzony plik odkładany jako `licznik.json.uszkodzony`.

## Instalacja na VPS (jednorazowo)

```sh
scp -i ~/.ssh/automotiv_vps licznik/licznik.js licznik/fudali-licznik.service ubuntu@15.235.100.231:/tmp/
ssh -i ~/.ssh/automotiv_vps ubuntu@15.235.100.231
sudo install -d -m 755 /opt/fudali-licznik
sudo install -m 644 /tmp/licznik.js /opt/fudali-licznik/licznik.js
sudo install -m 644 /tmp/fudali-licznik.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now fudali-licznik
curl -s http://127.0.0.1:3101/licznik    # {"month":"…","count":0}
```

Usługa: `DynamicUser`, tylko `127.0.0.1:3101`, zapis wyłącznie do `/var/lib/fudali-licznik/`. Caddy przekazuje do niej `/licznik` i `/licznik/*` (blok w `scripts/Caddyfile.fudali`).

Aktualizacja kodu: ponownie `install` pliku `licznik.js` i `sudo systemctl restart fudali-licznik`.

## Ręczny reset

```sh
sudo systemctl stop fudali-licznik && sudo rm -f /var/lib/fudali-licznik/licznik.json && sudo systemctl start fudali-licznik
```

## Testy

```sh
node --test licznik/
```

Sprawdzają granice miesiąca zimą i latem, zerowanie po zmianie miesiąca, limit 20/h, obce domeny (403), automaty, 405/413/404, brak ciasteczek i IP w pliku, uszkodzony plik.
