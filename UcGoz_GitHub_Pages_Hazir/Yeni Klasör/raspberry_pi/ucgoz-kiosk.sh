#!/usr/bin/env bash
# UçGöz'ü Raspberry Pi açılışında tam ekran (kiosk) başlatır.
# Kullanım: raspberry_pi/ucgoz-kiosk.sh   (KURULUM.md > "Açılışta otomatik başlatma")
DIZIN="$(cd "$(dirname "$0")/.." && pwd)"
cd "$DIZIN"
python3 sunucu.py --tarayici-acma &
sleep 3
TARAYICI=$(command -v chromium-browser || command -v chromium)
# Kamera Modülü (CSI) için libcamerify varsa onunla başlat, yoksa doğrudan
if command -v libcamerify >/dev/null 2>&1; then
  exec libcamerify "$TARAYICI" --kiosk --noerrdialogs --disable-infobars --use-fake-ui-for-media-stream http://localhost:8000
else
  exec "$TARAYICI" --kiosk --noerrdialogs --disable-infobars --use-fake-ui-for-media-stream http://localhost:8000
fi
