#!/usr/bin/env python3
"""UçGöz yerel sunucusu.

- Uygulama dosyalarını yalnızca bu cihazdan erişilecek şekilde (127.0.0.1) sunar.
- /api/sistem adresinde CPU sıcaklığı, RAM kullanımı ve cihaz modelini verir
  (Raspberry Pi'de /sys ve /proc dosyalarından okunur).
- Hiçbir görüntü veya kayıt sunucuya gönderilmez; kayıtlar tarayıcıda kalır.

Kullanım:  python3 sunucu.py            (varsayılan port 8000)
           python3 sunucu.py --port 8080
"""
import argparse
import http.server
import json
import os
import socketserver
import webbrowser

KOK = os.path.dirname(os.path.abspath(__file__))


def oku(yol):
    try:
        with open(yol, encoding="utf-8", errors="ignore") as f:
            return f.read().strip()
    except OSError:
        return None


def sistem_bilgisi():
    bilgi = {"cpu_temp": None, "ram_used_mb": None, "ram_total_mb": None, "model": None, "load1": None}
    sicaklik = oku("/sys/class/thermal/thermal_zone0/temp")
    if sicaklik and sicaklik.lstrip("-").isdigit():
        bilgi["cpu_temp"] = int(sicaklik) / 1000.0
    mem = oku("/proc/meminfo")
    if mem:
        d = {}
        for satir in mem.splitlines():
            p = satir.split()
            if len(p) >= 2 and p[1].isdigit():
                d[p[0].rstrip(":")] = int(p[1])
        if "MemTotal" in d and "MemAvailable" in d:
            bilgi["ram_total_mb"] = d["MemTotal"] / 1024
            bilgi["ram_used_mb"] = (d["MemTotal"] - d["MemAvailable"]) / 1024
    model = oku("/proc/device-tree/model")
    bilgi["model"] = model.replace("\x00", "") if model else "Yerel bilgisayar"
    try:
        bilgi["load1"] = os.getloadavg()[0]
    except (OSError, AttributeError):
        pass
    return bilgi


class Isleyici(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=KOK, **k)

    def do_GET(self):
        if self.path.startswith("/api/sistem"):
            veri = json.dumps(sistem_bilgisi()).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(veri)))
            self.end_headers()
            self.wfile.write(veri)
            return
        return super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, *a):
        pass  # erişim günlüğü tutulmaz


Isleyici.extensions_map.update({".js": "text/javascript", ".json": "application/json", ".bin": "application/octet-stream"})


def main():
    ap = argparse.ArgumentParser(description="UçGöz yerel sunucusu")
    ap.add_argument("--port", type=int, default=8000)
    ap.add_argument("--tarayici-acma", action="store_true", help="Tarayıcıyı otomatik açma")
    a = ap.parse_args()
    socketserver.TCPServer.allow_reuse_address = True
    try:
        with socketserver.ThreadingTCPServer(("127.0.0.1", a.port), Isleyici) as srv:
            adres = f"http://localhost:{a.port}"
            print(f"UçGöz çalışıyor: {adres}  (durdurmak için Ctrl+C)")
            if not a.tarayici_acma:
                try:
                    webbrowser.open(adres)
                except Exception:
                    pass
            try:
                srv.serve_forever()
            except KeyboardInterrupt:
                print("\nSunucu durduruldu.")
    except OSError as e:
        if "Address already in use" in str(e) or e.errno == 98 or e.errno == 10048:
            print(f"\n⚠ Hata: {a.port} numaralı port zaten kullanımda.")
            print(f"  Farklı bir port deneyin: python3 sunucu.py --port {a.port + 1}")
        else:
            print(f"\n⚠ Sunucu başlatılamadı: {e}")
        raise SystemExit(1)


if __name__ == "__main__":
    main()
