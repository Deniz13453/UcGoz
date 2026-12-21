#!/usr/bin/env python3
"""UçGöz'ün tek dosyalık HTML sürümünü üretir (UcGoz.html).

CSS, JavaScript, yüz modeli kütüphanesi ve model ağırlıkları dosyanın içine gömülür.
Oluşan dosya sunucu gerektirmeden çift tıklanarak tarayıcıda açılabilir.
Kullanım:  python3 tek_dosya_olustur.py
"""
import base64
import json
import os
import re

KOK = os.path.dirname(os.path.abspath(__file__))


def oku(yol):
    with open(os.path.join(KOK, yol), encoding="utf-8") as f:
        return f.read()


def guvenli(js):
    return js.replace("</script", "<\\/script")


def model(ad):
    manifest = json.loads(oku(f"models/{ad}-weights_manifest.json"))
    veri = b""
    for grup in manifest:
        for yol in grup["paths"]:
            with open(os.path.join(KOK, "models", yol), "rb") as f:
                veri += f.read()
    return {"manifest": manifest, "b64": base64.b64encode(veri).decode("ascii")}


html = oku("index.html")
html = html.replace('<link rel="stylesheet" href="css/style.css">', "<style>\n" + oku("css/style.css") + "\n</style>")
modeller = {"tiny": model("tiny_face_detector_model"), "expr": model("face_expression_model")}
gomulu = "<script>window.UCGOZ_MODELS=" + json.dumps(modeller) + ";</script>\n"


def degistir(m):
    yol = m.group(1)
    on = gomulu if yol == "lib/face-api.min.js" else ""
    return on + "<script>\n" + guvenli(oku(yol)) + "\n</script>"


html = re.sub(r'<script src="([^"]+)"></script>', degistir, html)
cikti = os.path.join(KOK, "UcGoz.html")
with open(cikti, "w", encoding="utf-8") as f:
    f.write(html)
print(f"Oluşturuldu: {cikti} ({os.path.getsize(cikti) / 1048576:.1f} MB)")
