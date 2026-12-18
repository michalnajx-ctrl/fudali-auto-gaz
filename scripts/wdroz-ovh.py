#!/usr/bin/env python3
"""Wgrywa pliki strony na hosting WWW OVH przez SFTP (hosting nie obsluguje FTPS).

Uzycie (w folderze repozytorium):
  set OVH_SFTP_USER=login  &  set OVH_SFTP_PASSWORD=...   (haslo tylko w zmiennej srodowiskowej)
  python scripts/wdroz-ovh.py [--host ssh.clusterNNN.hosting.ovh.net] [--katalog www]

Wysyla pliki z listy PLIKI (z biezacego drzewa roboczego) do katalogu strony na hoscie.
Nie kasuje niczego na serwerze (w tym danych licznika). Wymaga: pip install paramiko.
"""
import argparse, os, posixpath, sys
import paramiko

LISTA = ['index.html','polityka-prywatnosci.html','favicon.svg','og.png','robots.txt','sitemap.xml','licznik.php','.htaccess']

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--host", default="ssh.cluster129.hosting.ovh.net")
    ap.add_argument("--katalog", default="www")
    a = ap.parse_args()
    user, pw = os.environ.get("OVH_SFTP_USER"), os.environ.get("OVH_SFTP_PASSWORD")
    if not user or not pw:
        sys.exit("Ustaw OVH_SFTP_USER i OVH_SFTP_PASSWORD.")
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    # Klucz hosta musi byc znany (known_hosts); nieznany lub zmieniony = przerwanie.
    # Dodaj go raz: ssh-keyscan -t ed25519 HOST >> ~/.ssh/known_hosts  i porownaj z kluczami z deploy-ovh.yml Alvemy.
    c = paramiko.SSHClient()
    c.load_system_host_keys()
    c.set_missing_host_key_policy(paramiko.RejectPolicy())
    c.connect(a.host, port=22, username=user, password=pw, look_for_keys=False, allow_agent=False)
    s = c.open_sftp()
    for p in LISTA:
        loc = os.path.join(root, p)
        rem = posixpath.join(a.katalog, p)
        d = posixpath.dirname(rem)
        try:
            s.stat(d)
        except IOError:
            s.mkdir(d)
        s.put(loc, rem)
        print("wgrano", rem, os.path.getsize(loc), "B")
    s.close(); c.close()

if __name__ == "__main__":
    main()
