# UçGöz – Kurulum ve Kullanım Kılavuzu

UçGöz, Raspberry Pi gibi tek kartlı bilgisayarlarda **internete bağlanmadan** çalışan bir ön tarama panelidir.

- **Üniforma uygunluğu:** renk, okul arması ve kıyafet bütünlüğü kontrol edilir.
- **Duygu durumu:** yüz ifadesine dayalı bir gerginlik ön taraması yapılır.
- **Karşılaştırma:** sistem kararları nöbetçi öğretmen ve PDR uzmanı gözlemleriyle karşılaştırılır. Doğruluk, F1 ve Cohen's Kappa değerleri hesaplanır.

> Görüntüler yalnızca bellekte işlenir. Diske, sunucuya veya buluta kaydedilmez. Sistem kimlik tespiti, yoklama, disiplin kararı ya da psikolojik tanı üretmez.

---

## 1. Gereksinimler

| Bileşen | Öneri |
|---|---|
| Bilgisayar | Raspberry Pi 4 (4 GB) veya Raspberry Pi 5, **aktif soğutma (fan + soğutucu)** önerilir. Windows, Linux veya macOS bilgisayarda da çalışır. |
| İşletim sistemi | Raspberry Pi OS (64 bit, Bookworm veya sonrası) |
| Tarayıcı | Chromium veya Google Chrome (Firefox da çalışır) |
| Python | Python 3.8 veya üzeri (Raspberry Pi OS'ta hazır gelir) |
| Kamera | USB web kamerası **veya** Raspberry Pi Kamera Modülü (CSI) |

Ek bir kütüphane veya paket kurmanız gerekmez. Yüz algılama ve ifade modelleri `models/` klasöründe, uygulamayla birlikte gelir.

## 2. Kurulum

### En kolay yol: tek dosya (UcGoz.html)

`UcGoz.html` dosyasına çift tıklayın; Chrome, Chromium veya Edge'de açılır. Kurulum ve sunucu gerekmez.

- Tasarım, kod, yüz modeli ve model ağırlıkları bu dosyanın içindedir (yaklaşık 2 MB).
- Kamera, kalibrasyon, analiz ve kayıt özelliklerinin tümü çalışır.
- Tek fark: **CPU sıcaklığı ve sistem RAM'i** yalnızca `sunucu.py` ile açıldığında görünür. Raspberry Pi'deki performans ölçümleri için aşağıdaki sunuculu yolu kullanın.
- Kodda değişiklik yaptıktan sonra dosyayı yeniden üretmek için şu komutu çalıştırın:
  ```bash
  python3 tek_dosya_olustur.py
  ```

### Raspberry Pi / Linux

1. `UcGoz` klasörünü Pi'ye kopyalayın (örnek: `/home/pi/UcGoz`).
2. Terminali açın ve şu komutları çalıştırın:
   ```bash
   cd ~/UcGoz
   chmod +x baslat.sh raspberry_pi/ucgoz-kiosk.sh
   ./baslat.sh
   ```
3. Tarayıcıda `http://localhost:8000` adresi kendiliğinden açılır. Açılmazsa adresi elle yazın.

### Windows

1. Python'u https://www.python.org adresinden kurun. Kurulumda **"Add Python to PATH"** seçeneğini işaretleyin.
2. Zip dosyasını bir klasöre açın.
3. `baslat.bat` dosyasına çift tıklayın. Tarayıcı `http://localhost:8000` adresinde açılır.

### Neden `index.html` dosyasına çift tıklamıyoruz?

`index.html`, model dosyalarını `models/` klasöründen okur. Tarayıcılar, çift tıklanarak açılan sayfalarda bu okumaya izin vermez. Bu yüzden `index.html` ya `baslat` komutuyla açılmalı ya da tek dosya sürümü (`UcGoz.html`) kullanılmalıdır. `sunucu.py`:

- dosyaları yalnızca bu cihaza sunar (127.0.0.1),
- `/api/sistem` adresinden CPU sıcaklığını ve RAM kullanımını okur. Performans ekranı bu bilgiyi kullanır.

Port değiştirmek için şu komutu kullanın:

```bash
python3 sunucu.py --port 8080
```

## 3. Kamera bağlantısı

- **USB kamera:** Takın ve uygulamada **Kamera → Kamerayı başlat** düğmesine basın. Tarayıcı izin isterse **İzin ver**'i seçin.
- **Raspberry Pi Kamera Modülü (CSI):** Bookworm sürümünde Chromium bu kamerayı doğrudan görmeyebilir. Bu durumda aşağıdaki komutlarla Chromium'u `libcamerify` ile başlatın:
  ```bash
  sudo apt install libcamera-v4l2
  libcamerify chromium-browser http://localhost:8000
  ```
  Kamera listede yine görünmezse USB kamera kullanın.
- Kamera, öğrenci geçiş noktasına göğüs hizasında ve **sabit açıyla** yerleştirilmelidir. Yapay ışık desteği arma algılamayı belirgin biçimde iyileştirir.

## 4. Açılışta otomatik başlatma (kiosk kipi, isteğe bağlı)

```bash
mkdir -p ~/.config/autostart
cp ~/UcGoz/raspberry_pi/ucgoz.desktop ~/.config/autostart/
```

`ucgoz.desktop` dosyasındaki `Exec=` satırı klasörün yerini gösterir. Klasör `/home/pi/UcGoz` dışındaysa bu satırı düzenleyin. Pi yeniden başladığında panel tam ekran açılır. Çıkmak için `Alt + F4` tuşlarına basın.

## 5. İlk kullanım adımları

1. **Demo ile deneyin.** Uygulama ilk açılışta **Demo** kaynağıyla başlar. Bu kipte yüzsüz sentetik bir manken farklı kıyafet, ışık ve mesafe koşullarında kameranın önünden geçer. Demo kipinde yüz ifadesi olasılıkları **simüle edilir**; bunlar gerçek ölçüm değildir.
2. **Kalibrasyon** (gerçek kullanımdan önce zorunlu):
   - Okul üniformalı bir manken veya örnek kıyafeti kameranın önüne koyun ve **Referans renk al** düğmesine basın. Farklı ışık koşulları için birkaç referans renk eklenebilir.
   - **Okul arması referansı** için armanın görselini yükleyin (**Görsel yükle**) ya da canlı görüntüden alın (**Canlı görüntüden al**).
   - **Anlık ölçüm** kutusundaki kapsama oranına ve arma skoruna bakarak eşik değerlerini ayarlayın.
3. **Canlı tarama:** Algılanan her kişi için şu bilgiler kartta görünür:
   - anonim takip numarası (K-01, K-02 …),
   - renk, arma ve bütünlük kontrolleri,
   - zamansal oylama sonucu,
   - yüz ifadesi olasılıkları.

   Sistem belirsiz kaldığında **İnsan kontrolü gerekli** sonucunu verir. Gerginlik göstergesi ardışık karelerde sürekli yüksek kalırsa, **Rehberlik servisi için destek sinyalleri** listesine yalnızca numara ve saat yazılır.
4. **Gözlem kaydı:** Kişi kartındaki **Gözlem kaydet** düğmesine basın. Nöbetçi öğretmen ve PDR uzmanının gözlemlerini, ışık ve mesafe koşulunu seçin. Bu kayıtlar uyum analizinin verisidir.
5. **Uyum Analizi** ekranında şu sonuçlar görülür:
   - karmaşıklık matrisi,
   - kesinlik, duyarlılık ve F1,
   - Cohen's Kappa,
   - ışığa ve mesafeye göre doğruluk,
   - insan kontrolüne yönlendirme etkinliği,
   - duygu sinyalinin hatalı uyarı oranı.

   **Demo deneyini çalıştır** düğmesi, sentetik mankenlerle 4 kıyafet × 3 ışık × 3 mesafe × 3 tekrar = 108 denemelik bir örnek deney yürütür.
6. **Performans:** FPS, gecikme (ms), RAM (MB) ve CPU sıcaklığı (°C) görüntülenir. **Günlüğü kaydet** açıkken her 5 saniyede bir ölçüm kaydedilir. Yüz algılayıcının giriş boyutunu (160, 224, 320 veya 416) değiştirerek hız ile doğruluk arasındaki dengeyi karşılaştırabilirsiniz.
7. **Anonim Kayıtlar:** Tüm kayıtları **CSV indir** ile Excel'e aktarın (noktalı virgülle ayrılmış, Türkçe karakter uyumlu). **Yedek al (JSON)** ile ayarları ve kayıtları başka bir cihaza taşıyabilirsiniz.

## 6. Nasıl çalışır? (kademeli işlem hattı)

1. **Görüntü yakalama:** Kamera karesi tarayıcı belleğine alınır.
2. **Yüz algılama:** Tiny Face Detector modeli kişinin yüz kutusunu bulur. Bu adımda **kimlik tanıma yapılmaz**. Yüz kutusundan üst kıyafet (gövde) bölgesi geometrik olarak hesaplanır.
3. **Takip:** Kutular ByteTrack mantığıyla, iki aşamalı IoU eşleştirmesi ve hız tahminiyle kareler arasında eşlenir. Böylece aynı kişi bir kez sayılır.
4. **Üniforma analizi:**
   - Gövde bölgesinde parlaklık normalizasyonu yapılır.
   - CIELAB renk uzayında, referans renge göre ΔE farkı ve kapsama oranı hesaplanır.
   - Sol göğüs bölgesinde, arma şablonuyla çok ölçekli normalize çapraz korelasyon ve renk histogramı karşılaştırması yapılır.
   - Son N karede zamansal oylama uygulanır.
5. **Duygu ön taraması:** FaceExpressionNet ile nötr, mutlu, üzgün, öfkeli, korkmuş ve şaşkın olasılıkları hesaplanır. Gerginlik göstergesi pencere boyunca sürekli eşiği aşarsa destek sinyali üretilir.
6. **Belirsizlik yönetimi:** Skor eşiğe çok yakınsa, ışık yetersizse veya ardışık kararlar tutarsızsa sistem karar vermez ve sonucu insan kontrolüne yönlendirir.

## 7. Klasör yapısı

```
UcGoz/
├─ UcGoz.html            Tek dosya sürümü (çift tıklayıp açın)
├─ index.html            Arayüz (sunucuyla açılır)
├─ tek_dosya_olustur.py  UcGoz.html dosyasını yeniden üretir
├─ css/style.css         Görünüm
├─ js/app.js             Ekranlar, işlem hattı, kayıtlar
├─ js/vision.js          Renk (CIELAB), arma eşleştirme, bütünlük kararı
├─ js/tracker.js         Anonim çoklu kişi takibi
├─ js/emotion.js         Yüz algılama ve ifade ön taraması, zamansal oylama
├─ js/metrics.js         Karmaşıklık matrisi, F1, Cohen's Kappa
├─ js/charts.js          Grafikler
├─ js/demo.js            Sentetik manken sahnesi
├─ js/db.js              Tarayıcı içi kayıt deposu (IndexedDB)
├─ lib/face-api.min.js   Yüz algılama/ifade kütüphanesi (MIT lisansı)
├─ models/               Yerel model ağırlıkları
├─ sunucu.py             Yerel sunucu + CPU sıcaklığı/RAM bilgisi
├─ baslat.sh / baslat.bat
└─ raspberry_pi/         Kiosk başlatma dosyaları
```

## 8. Sorun giderme

| Sorun | Çözüm |
|---|---|
| “Yüz modeli: yüklenemedi” | `UcGoz.html` dosyasını açın ya da `index.html`'i `baslat.sh` / `baslat.bat` ile başlatın. |
| Kamera listesi boş | Tarayıcıda kamera iznini verin. CSI kamera için 3. bölümdeki `libcamerify` adımını uygulayın. |
| `Address already in use` hatası | Uygulama zaten açık olabilir. Farklı port deneyin: `python3 sunucu.py --port 8080` |
| FPS düşük | Ayarlar'dan yüz algılayıcı giriş boyutunu 224 veya 160 yapın. Analiz hızı sınırını düşürün ve fan kullanın. |
| Arma bulunamıyor | Kalibrasyon'da armayı yeniden alın, ışığı artırın, kamerayı yaklaştırın veya arma eşiğini düşürün. |
| CPU sıcaklığı “—” | Sıcaklık yalnızca `sunucu.py` ile açıldığında ve Linux/Raspberry Pi üzerinde okunur. |

## 9. Gizlilik ve Etik

### 9.1 Saklanan Veriler

| Veri | Nerede saklanır? | Tarayıcı dışına çıkar mı? |
|------|-----------------|--------------------------|
| Görüntü / kamera karesi | Yalnızca RAM (işlem sonrası silinir) | Hayır |
| Yüz kutusu ve ifade olasılıkları | Yalnızca RAM (kare bitiminde silinir) | Hayır |
| Gözlem kayıtları (sayısal + serbest not) | Tarayıcı IndexedDB (yerel) | Hayır — yalnızca CSV/JSON indir ile |
| Performans günlükleri | Tarayıcı IndexedDB (yerel) | Hayır — yalnızca CSV/JSON indir ile |
| Ayarlar | Tarayıcı localStorage | Hayır |

> **Kayıtları silmek için:** Kayıtlar ekranındaki tüm kayıtları silme düğmesini kullanın veya tarayıcı geliştirici araçlarından IndexedDB → `ucgoz` veritabanını temizleyin. Gözlem notu alanına ad, numara gibi kişisel bilgi yazmayın.

### 9.2 Duygu Ön Taraması — Sınırlar ve Etik Kullanım

- Yüz ifadesi analizi, anlık kamera karesindeki piksel dağılımından hesaplanan istatistiksel bir tahmindir.
- **Gerginlik göstergesi bir tanı değildir.** Yüksek skor; ışık koşulları, kamera açısı, kişinin gözlük/şapka kullanması veya geçici ifade değişikliklerinden kaynaklanabilir.
- Sistemin duygu çıktısı:
  - Disiplin işlemi başlatmak için **kullanılamaz**,
  - Psikolojik tanı koymak için **kullanılamaz**,
  - Öğrenci hakkında otomatik karar üretmek için **kullanılamaz**.
- Sinyal yalnızca PDR uzmanının kendi gözlemi için bir ön bilgidir; uzman bu sinyali değerlendirip değerlendirmemeye kendisi karar verir.

### 9.3 Kimlik ve Takip

- Takip numaraları (K-01 …) yalnızca o oturumda geçerlidir; uygulama kapatılınca sıfırlanır.
- Takip numaraları hiçbir biyometrik veriyle veya öğrenci kimliğiyle eşleştirilmez.

### 9.4 Kullanım Öncesi Gereklilikler

- Gerçek öğrencilerle kullanımdan önce **veli onamı** ve **okul yönetimi onayı** alınmalıdır.
- İlk testler manken veya örnek kıyafetle yapılmalıdır.
- Sistemin karar verme yetkisi yoktur; nihai değerlendirme her zaman yetkili bir insan tarafından yapılmalıdır.

## 10. Lisanslar

- Yüz algılama ve ifade modelleri: `@vladmandic/face-api` (MIT lisansı, bkz. `lib/face-api-LICENSE.txt`).
- UçGöz kaynak kodu proje ekibinin kullanımı içindir.
