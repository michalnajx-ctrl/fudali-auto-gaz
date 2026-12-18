<?php
/*
 * Licznik wyświetleń strony w bieżącym miesiącu kalendarzowym (strefa Europe/Warsaw).
 * Zastępuje usługę Node (licznik/licznik.js) po przeniesieniu strony na hosting WWW.
 *
 *   GET  /licznik      -> {"month":"RRRR-MM","count":N} bez zwiększania
 *   POST /licznik/hit  -> zlicza jedno wyświetlenie i zwraca nową wartość
 *   (.htaccess kieruje oba adresy do tego pliku; sam licznik.php działa tak samo)
 *
 * - Bez ciasteczek, bez zapisywania IP i User-Agentów: w pliku licznika jest tylko {"month","count"}.
 * - Zerowanie 1. dnia miesiąca o 00:00 czasu polskiego, bez crona.
 * - POST tylko z tej samej strony: obcy Origin (lub Sec-Fetch-Site inny niż same-origin) dostaje 403.
 * - Boty, automaty i przeglądarki headless nie są liczone (dostają aktualny stan).
 * - Ochrona przed nabijaniem: najwyżej 20 zliczeń z jednego IP na godzinę. Zamiast IP zapisywany
 *   jest skrót z losową solą zmienianą co godzinę (razem z nią znikają skróty z poprzedniej godziny).
 * - Dane leżą poza katalogiem strony (katalog domowy konta), a gdy się nie da: w licznik-dane/
 *   (zablokowany przez .htaccess). Publikacja plików strony ich nie rusza.
 * Działa na PHP 7.0+.
 */

const LICZNIK_LIMIT = 20;   // zliczeń z jednego IP w ciągu godziny
const LICZNIK_BOT = '/bot|crawl|spider|slurp|scrap|fetch|preview|monitor|uptime|curl|wget|python|httpclient|okhttp|java\/|go-http|axios|node-fetch|undici|libwww|headless|phantom|lighthouse|pagespeed|facebookexternalhit|embedly|whatsapp|telegram|discord|skype/i';

function licznik_miesiac($ts)
{
    $d = new DateTime('@' . (int) $ts);
    $d->setTimezone(new DateTimeZone('Europe/Warsaw'));
    return $d->format('Y-m');
}

/* Katalog na dane licznika (tworzony przy pierwszym użyciu). */
function licznik_katalog()
{
    $env = getenv('LICZNIK_DIR'); // testy lokalne
    $kandydaci = [];
    if ($env) {
        $kandydaci[] = $env;
    } else {
        $home = getenv('HOME');
        if ($home && is_dir($home)) {
            $kandydaci[] = rtrim($home, '/') . '/licznik-' . preg_replace('/[^a-z0-9]+/', '-', strtolower(basename(__DIR__)));
        }
        $kandydaci[] = __DIR__ . '/licznik-dane';
    }
    foreach ($kandydaci as $dir) {
        if (!is_dir($dir) && !@mkdir($dir, 0700, true)) {
            continue;
        }
        if (!is_writable($dir)) {
            continue;
        }
        $rd = rtrim(str_replace('\\', '/', realpath($dir)), '/') . '/';
        $rs = rtrim(str_replace('\\', '/', realpath(__DIR__)), '/') . '/';
        if (strpos($rd, $rs) === 0) {
            // Katalog wewnątrz strony: bez zabezpieczenia .htaccess nie używamy go wcale.
            $ht = $dir . '/.htaccess';
            if (!is_file($ht)) {
                @file_put_contents($ht, "Require all denied\n<IfModule !mod_authz_core.c>\nOrder allow,deny\nDeny from all\n</IfModule>\n");
            }
            if (!is_file($ht)) {
                continue;
            }
        }
        return $dir;
    }
    return null;
}

function licznik_czytaj_json($plik)
{
    $raw = @file_get_contents($plik);
    $v = $raw === false ? null : json_decode($raw, true);
    return is_array($v) ? $v : null;
}

/* Zapis atomowy: plik tymczasowy i rename (nigdy pół pliku). */
function licznik_zapisz_json($plik, $dane)
{
    $tmp = $plik . '.' . getmypid() . '.tmp';
    if (@file_put_contents($tmp, json_encode($dane) . "\n", LOCK_EX) === false) {
        return false;
    }
    @chmod($tmp, 0600);
    if (!@rename($tmp, $plik)) {
        @unlink($tmp);
        return false;
    }
    return true;
}

/* Bieżący stan. Inny miesiąc w pliku = nowy miesiąc, licznik 0. */
function licznik_stan($dir, $ts)
{
    $m = licznik_miesiac($ts);
    $s = licznik_czytaj_json($dir . '/licznik.json');
    if ($s && isset($s['month'], $s['count']) && $s['month'] === $m && is_int($s['count']) && $s['count'] >= 0) {
        return ['month' => $m, 'count' => $s['count']];
    }
    return ['month' => $m, 'count' => 0];
}

/* Czy z tego IP można jeszcze zliczyć wyświetlenie w bieżącej godzinie (i odnotuj je). */
function licznik_ip_ok($dir, $ip, $ts)
{
    $plik = $dir . '/limity.json';
    $okno = (int) floor($ts / 3600);
    $l = licznik_czytaj_json($plik);
    if (!$l || !isset($l['okno'], $l['sol'], $l['ip']) || $l['okno'] !== $okno || !is_array($l['ip'])) {
        $l = ['okno' => $okno, 'sol' => bin2hex(random_bytes(16)), 'ip' => []];
    }
    $klucz = substr(hash_hmac('sha256', $ip, $l['sol']), 0, 20);
    $n = isset($l['ip'][$klucz]) ? (int) $l['ip'][$klucz] : 0;
    if ($n >= LICZNIK_LIMIT || count($l['ip']) >= 20000) {
        return false;
    }
    $l['ip'][$klucz] = $n + 1;
    return licznik_zapisz_json($plik, $l); // gdy nie da się zapisać limitu, nie zliczamy
}

/* Zlicza jedno wyświetlenie (pod blokadą pliku) i zwraca stan. */
function licznik_dodaj($dir, $ip, $ts)
{
    $lock = @fopen($dir . '/licznik.lock', 'c');
    if (!$lock || !flock($lock, LOCK_EX)) {
        return licznik_stan($dir, $ts);
    }
    $s = licznik_stan($dir, $ts);
    if (licznik_ip_ok($dir, $ip, $ts)) {
        $s['count'] += 1;
        licznik_zapisz_json($dir . '/licznik.json', $s);
    }
    flock($lock, LOCK_UN);
    fclose($lock);
    return $s;
}

function licznik_odpowiedz($kod, $dane, $extra = [])
{
    http_response_code($kod);
    header('Content-Type: application/json; charset=UTF-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    header('X-Robots-Tag: noindex');
    foreach ($extra as $h) {
        header($h);
    }
    echo json_encode($dane, JSON_UNESCAPED_UNICODE);
    exit;
}

/* POST tylko z tej samej strony: obce domeny dostają 403 (bez nagłówków CORS). */
function licznik_ta_sama_strona()
{
    $site = isset($_SERVER['HTTP_SEC_FETCH_SITE']) ? $_SERVER['HTTP_SEC_FETCH_SITE'] : '';
    if ($site !== '' && $site !== 'same-origin') {
        return false;
    }
    $origin = isset($_SERVER['HTTP_ORIGIN']) ? $_SERVER['HTTP_ORIGIN'] : '';
    if ($origin === '') {
        return true;
    }
    $p = parse_url($origin);
    if (!$p || empty($p['host'])) {
        return false;
    }
    $host = strtolower($p['host'] . (isset($p['port']) ? ':' . $p['port'] : ''));
    return $host === strtolower(isset($_SERVER['HTTP_HOST']) ? $_SERVER['HTTP_HOST'] : '');
}

if (defined('LICZNIK_TEST')) {
    return;
}

$metoda = isset($_SERVER['REQUEST_METHOD']) ? $_SERVER['REQUEST_METHOD'] : '';
if ($metoda !== 'GET' && $metoda !== 'HEAD' && $metoda !== 'POST') {
    licznik_odpowiedz(405, ['error' => 'metoda'], ['Allow: GET, HEAD, POST']);
}
if (isset($_SERVER['CONTENT_LENGTH']) && (int) $_SERVER['CONTENT_LENGTH'] > 1024) {
    licznik_odpowiedz(413, ['error' => 'za duże żądanie']);
}
$dir = licznik_katalog();
if ($dir === null) {
    licznik_odpowiedz(503, ['error' => 'licznik niedostępny']);
}
$teraz = time();

if ($metoda !== 'POST') {
    licznik_odpowiedz(200, licznik_stan($dir, $teraz));
}
if (!licznik_ta_sama_strona()) {
    licznik_odpowiedz(403, ['error' => 'obca domena']);
}
$ua = isset($_SERVER['HTTP_USER_AGENT']) ? $_SERVER['HTTP_USER_AGENT'] : '';
if ($ua === '' || preg_match(LICZNIK_BOT, $ua)) {
    licznik_odpowiedz(200, licznik_stan($dir, $teraz));
}
$ip = isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : 'brak';
licznik_odpowiedz(200, licznik_dodaj($dir, $ip, $teraz));
