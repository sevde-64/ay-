# Caretta LightLab – Türkçe Kurulum ve Kullanım Kılavuzu

**Caretta LightLab**, "Caretta'nın Pusulası: Ay Işığı ve Yapay Kıyı Aydınlatmasının Fiziksel Yönelim Modeline Etkisi" projesi için geliştirilmiş, ışık kontrastı ve yönelim verilerini toplayan, analiz eden ve raporlayan bir web platformudur. İnternet bağlantısı gerektirmez; hiçbir veri dışarı gönderilmez.

---

## 1. Klasör yapısı

```
caretta-lightlab/
├── index.html                  ← Platformu açan ana dosya
├── css/style.css               ← Görünüm
├── js/
│   ├── app.js                  ← Uygulama mantığı (sekmeler, veri, rapor)
│   ├── stats.js                ← İstatistik (ortalama, SS, ANOVA, Pearson, p-değeri)
│   ├── charts.js               ← Grafik çizimi (SVG, PNG dışa aktarma)
│   ├── sim.js                  ← Fiziksel model ve yönelim algoritması (dijital ikiz)
│   └── serial.js               ← Arduino USB bağlantısı (Web Serial)
├── arduino/caretta_yonelim/
│   └── caretta_yonelim.ino     ← Arduino yazılımı
├── ornek-veri/bos_veri_sablonu.csv
├── belgeler/ekran-goruntuleri/ ← Platform ekran görüntüleri
├── baslat-windows.bat          ← (İsteğe bağlı) yerel sunucuyla başlatma
├── baslat-mac-linux.sh         ← (İsteğe bağlı) yerel sunucuyla başlatma
└── KURULUM.md                  ← Bu dosya
```

## 2. Gereksinimler

| Bileşen | Gereksinim |
|---|---|
| Bilgisayar | Windows 10/11, macOS veya Linux |
| Tarayıcı | **Google Chrome** veya **Microsoft Edge** (güncel sürüm). Arduino bağlantısı yalnızca bu iki tarayıcıda çalışır; analiz özellikleri Firefox/Safari'de de çalışır. |
| Arduino (isteğe bağlı) | Arduino Uno veya Nano, 2 × BH1750 ışık sensörü, 1 × SG90 servo, 2 × LED + 220 Ω direnç, USB kablosu |
| Yazılım (isteğe bağlı) | Arduino IDE 2.x – https://www.arduino.cc/en/software |

## 3. Platformu açma (en kolay yol)

1. Zip dosyasını sağ tıklayıp **Tümünü ayıkla** deyin (zip içinden doğrudan açmayın).
2. `caretta-lightlab` klasöründeki **`index.html`** dosyasına sağ tıklayın → **Birlikte aç → Google Chrome**.
3. Platform açılır. Denemek için **Veri Toplama → Örnek veri yükle** düğmesine basın.

> ⚠ **Örnek veri** fiziksel modelin simülasyonuyla üretilir ve gerçek deney verisi **değildir**. Ekranın üstünde sarı uyarı görünür. Kendi deneylerinize başlamadan önce **Veri Toplama → Tüm verileri sil** ile temizleyin.

### Alternatif: yerel sunucu ile açma
Bazı kurumsal bilgisayarlarda `file://` adresinde USB erişimi kapalı olabilir. Bu durumda:
- **Windows:** `baslat-windows.bat` dosyasına çift tıklayın.
- **macOS / Linux:** Terminalde `sh baslat-mac-linux.sh` yazın.

Bu betikler bilgisayarınızdaki Python ile `http://localhost:8000` adresinde platformu açar (Python yüklü değilse https://www.python.org adresinden kurun ve kurulumda **"Add Python to PATH"** kutusunu işaretleyin).

## 4. Arduino kurulumu

### 4.1 Devre bağlantıları

| Parça | Bağlantı |
|---|---|
| BH1750 #1 – **DENİZ** sensörü | VCC→5V, GND→GND, SDA→A4, SCL→A5, **ADDR→GND** (adres 0x23) |
| BH1750 #2 – **KARA** sensörü | VCC→5V, GND→GND, SDA→A4, SCL→A5, **ADDR→3.3V** (adres 0x5C) |
| SG90 servo | Kahverengi→GND, Kırmızı→5V, Turuncu→**D9** |
| Ay ışığı LED'i | **D5** → 220 Ω → LED (+) ; LED (−) → GND |
| Kıyı (yapay) ışık LED'i | **D6** → 220 Ω → LED (+) ; LED (−) → GND |
| Başlat düğmesi (isteğe bağlı) | **D2** → düğme → GND |

İki sensörün ADDR uçlarının farklı bağlanması önemlidir; aynı I²C hattında iki farklı adresle çalışırlar.

### 4.2 Yazılımı yükleme
1. Arduino IDE'yi açın → **Araçlar → Kütüphaneleri Yönet** → "**BH1750**" yazın → *Christopher Laws* kütüphanesini kurun.
2. **Dosya → Aç** → `arduino/caretta_yonelim/caretta_yonelim.ino`.
3. **Araçlar → Kart** → Arduino Uno (veya Nano), **Araçlar → Port** → kartın bağlı olduğu COM portu.
4. **Yükle (→)** düğmesine basın. Seri Port Ekranı'nı 115200 baud ile açarsanız `INFO,Sensorler hazir` yazısını görmelisiniz. Sonra Seri Port Ekranı'nı **kapatın** (port aynı anda tek programa açılabilir).

### 4.3 Platforma bağlama
1. Platformda **Veri Toplama** sekmesine gidin → **USB ile bağlan**.
2. Açılan pencereden Arduino'nun portunu seçin (ör. "USB-SERIAL CH340" ya da "Arduino Uno").
3. Üstte yeşil **● Arduino bağlı** etiketi ve canlı I<sub>deniz</sub>, I<sub>kara</sub>, C değerleri görünür.
4. Formdan ay açısı ve yapay ışık düzeyini seçin → **Seçili koşulda denemeyi başlat**. Deneme bitince ölçüm tabloya otomatik eklenir.

> Ay ışığı açısı fiziksel düzenekte elle ayarlanır (LED'i 30°/45°/60° açılı tutucuya yerleştirin); platformda seçtiğiniz açı yalnızca kayıt içindir.

## 5. Önerilen deney akışı

1. **Sensör Kalibrasyonu:** İki sensörü yan yana, aynı LED'e bakacak şekilde koyun. LED'i 4–5 farklı parlaklıkta tutarken iki değeri kaydedin ("Arduino'dan oku" düğmesi değerleri otomatik doldurur). R² ≥ 0,98 olmalı. "Kalibrasyonu tüm analizlere uygula" kutusunu işaretleyin. İsterseniz a ve b değerlerini `.ino` dosyasındaki `KAL_A` ve `KAL_B` satırlarına da yazabilirsiniz.
2. **Fiziksel Simülatör:** Koşullarınızın beklenen sonucunu inceleyin (hipotezi netleştirmek için).
3. **Veri Toplama:** 3 açı × 4 ışık düzeyi = **12 deney kodu** (D1-30 … D4-60), her biri en az **5 tekrar** (toplam ≥ 60 deneme). Gösterge Paneli'ndeki tamamlanma tablosu yeşile döndüğünde veri toplama tamamdır.
4. **Analiz ve Grafikler:** Şekil 1–7'yi inceleyin, her birini **PNG** düğmesiyle indirin.
5. **Tablo 1 ve Rapor:** **Word'e kopyala** ile Tablo 1'i şablona yapıştırın; metin taslaklarını kendi cümlelerinizle düzenleyin.
6. **Yedek:** Her deney gününün sonunda **Tam yedek (JSON)** alın. Veriler tarayıcının yerel deposunda tutulur; tarayıcı geçmişi temizlenirse silinebilir.

## 6. Hesaplama yöntemleri

- **Michelson kontrastı:** C = (I<sub>deniz</sub> − I<sub>kara</sub>) / (I<sub>deniz</sub> + I<sub>kara</sub>)
- **Doğru yönelim:** Son yönelim açısı ≥ 90° − tolerans (varsayılan tolerans 30°, Analiz sekmesinden değiştirilebilir)
- **Doğru yönelim oranı (%):** doğru deneme / toplam tekrar × 100
- **İstatistik:** tek yönlü ANOVA (F, p, η²) ve Pearson korelasyonu (r, R², p); α = 0,05
- **Fiziksel model:** E = I·sin θ / d² (Lambert kosinüs yasası), I<sub>deniz</sub> = ρ<sub>deniz</sub>·E, I<sub>kara</sub> = ρ<sub>kara</sub>·E + yapay ışık

## 7. Sık karşılaşılan sorunlar

| Sorun | Çözüm |
|---|---|
| "USB ile bağlan" düğmesi hata veriyor | Chrome veya Edge kullanın. Arduino IDE'nin Seri Port Ekranı açıksa kapatın. |
| Port listesinde Arduino görünmüyor | Klon kartlar için CH340 sürücüsünü kurun; farklı USB kablosu deneyin (bazı kablolar yalnızca şarj içindir). |
| `INFO,HATA: sensor bulunamadi` | SDA/SCL kablolarını ve iki sensörün ADDR bağlantılarını kontrol edin. |
| Servo titriyor | Servoyu ayrı 5 V kaynaktan besleyin, GND'leri birleştirin. |
| Veriler kayboldu | Gizli pencerede veriler saklanmaz. Normal pencerede çalışın ve JSON yedeği alın. |
| Grafikler boş | Analiz için en az 3, araştırma soruları için en az 8 ölçüm gerekir. |

## 8. Etik not
Platform canlı hayvan verisi kullanmaz. Fiziksel model yalnızca optik kontrastı ve sensör tabanlı yönelim mekanizmasını temsil eder; gerçek deniz kaplumbağası davranışını birebir temsil etmez. Simülasyon ve örnek veri çıktıları **deney bulgusu olarak raporlanmamalıdır**.

---
Caretta LightLab v1.0 · Lisans: eğitim ve araştırma amaçlı serbest kullanım
