# UçGöz – Değişiklik Günlüğü

## v1.1-iyilestirilmis (2026-12-21)

### Etik ve Uyarı İyileştirmeleri

- **emotion.js:** Modülün en üstüne ETİK UYARI yorumu eklendi. Duygu çıktısının otomatik karar, disiplin işlemi veya psikolojik tanı amacıyla kullanılamayacağı açıkça belirtildi.
- **emotion.js:** `BILGILENDIRME_UYARISI` sabit metni eklendi. Bu metin UI katmanında gerginlik göstergesinin yanında görüntülenir.
- **emotion.js:** `summarize()` çıktısına `informational: true` alanı eklendi; kodun her katmanında çıktının yalnızca bilgilendirici amaçlı olduğu hatırlatılır.
- **emotion.js:** `tension()` fonksiyonuna açıklayıcı yorum eklendi.
- **app.js (renderTracks):** Gerginlik göstergesinin altına kullanıcıya görünür ⚠️ uyarı metni eklendi.
- **app.js (openObs):** Gözlem kayıt penceresindeki duygu özetine uyarı notu eklendi.

### Veri Güvenliği İyileştirmeleri

- **db.js:** `safeAdd(store, obj)` metodu eklendi. Aynı ID'ye sahip kayıt zaten varsa otomatik olarak benzersiz bir son ek üretilir; böylece sessiz üzerine yazma önlenir.
- **db.js:** `genId(prefix)` yardımcı fonksiyonu eklendi. Zaman damgası ve rastgele karakterlerden oluşan benzersiz ID üretir.
- **app.js (makeRecord):** Kayıt ID'si artık `G-NNNNNN-TIMESTAMPRND` formatındadır. Sayaç + zaman damgası + rastgele son ek ile çakışma riski ortadan kalkar.

### Sunucu Güvenilirliği

- **sunucu.py:** Port meşgul durumu (`Address already in use`) için try/except ile açık hata mesajı ve alternatif port önerisi eklendi.
- **sunucu.py:** Zaten 127.0.0.1'e bağlı durumdaydı (yalnızca yerel erişim kısıtlaması korundu).

### Belgeleme İyileştirmeleri

- **README.md:** "Gizlilik ve Etik" bölümü eklendi. Duygu göstergesinin kullanım sınırları ve veri depolama özeti yer alıyor.
- **KURULUM.md Bölüm 9:** Kapsamlı yeniden yazım:
  - 9.1: Saklanan veriler tablosu (IndexedDB, localStorage, RAM)
  - 9.2: Duygu ön taramasının sınırları ve etik kullanım kuralları
  - 9.3: Takip numaralarının kimliksizliği
  - 9.4: Kullanım öncesi gereklilikler (veli onamı, okul onayı)

### Bilinen Sınırlamalar

- Gözlem kayıtlarındaki serbest "Not" alanı otomatik maskelenmez; kullanıcı kişisel bilgi yazmamalıdır.
- Kayıtlar için otomatik saklama süresi (ör. X gün sonra silme) bu sürümde yoktur; silme elle yapılır.
- `UcGoz.html` tek dosya sürümü bu değişikliklerle yeniden üretilmedi; güncel sürüm için `python3 tek_dosya_olustur.py` çalıştırılmalıdır.

---

## v1.0 (orijinal sürüm)

İlk yayın. Temel üniforma uygunluğu, duygu ön tarama ve analiz ekranları.
