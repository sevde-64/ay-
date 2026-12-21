/*
 * Caretta LightLab – Fiziksel Yönelim Modeli (Arduino Uno / Nano)
 * ----------------------------------------------------------------
 * İki BH1750 dijital ışık sensörü (deniz ve kara yönü) ve bir servo motor
 * kullanarak deniz-kara ışık kontrastına göre yönelir. Platformdaki
 * simülatör (js/sim.js) bu algoritmanın birebir aynısını kullanır.
 *
 * Bağlantılar:
 *   BH1750 #1 (DENİZ): VCC→5V, GND→GND, SDA→A4, SCL→A5, ADDR→GND  (adres 0x23)
 *   BH1750 #2 (KARA) : VCC→5V, GND→GND, SDA→A4, SCL→A5, ADDR→3.3V (adres 0x5C)
 *   Servo (SG90)     : Kahverengi→GND, Kırmızı→5V, Turuncu→D9
 *   Ay LED'i         : D5 (PWM) → 220Ω → LED → GND
 *   Kıyı LED'i       : D6 (PWM) → 220Ω → LED → GND (yapay ışık düzeyi)
 *   Başlat düğmesi   : D2 → düğme → GND (isteğe bağlı, bilgisayarsız deneme)
 *
 * Gerekli kütüphaneler (Araçlar → Kütüphaneleri Yönet):
 *   "BH1750" (Christopher Laws), "Servo" (Arduino, yüklü gelir)
 *
 * Seri protokol (115200 baud):
 *   Gönderilen: LIVE,<iDeniz>,<iKara>,<modelAci>
 *               DATA,<kod>,<aci>,<duzeyNo>,<tekrar>,<iDenizOrt>,<iKaraOrt>,<yonelim>,<sureMs>
 *   Alınan    : S,<kod>,<aci>,<duzeyNo>,<tekrar>   → deneme başlat
 *               H                                  → modeli 0° konuma getir
 */
#include <Wire.h>
#include <BH1750.h>
#include <Servo.h>

BH1750 sensorDeniz(0x23);
BH1750 sensorKara(0x5C);
Servo servo;

// ---- Algoritma parametreleri (platformdaki simülatörle aynı) ----
const float KAZANC      = 6.0;     // her adımda dönüş = KAZANC × C (derece)
const float OLU_BOLGE   = 0.05;    // |C| bunun altındaysa hareket etme
const unsigned long ADIM_MS  = 50; // kontrol döngüsü periyodu
const unsigned long SURE_SINIRI_MS = 15000;
const float TOLERANS    = 30.0;    // doğru yönelim toleransı (derece)

// ---- Pinler ----
const int SERVO_PIN = 9, AY_LED = 5, KIYI_LED = 6, DUGME = 2;
// Yapay ışık düzeyleri için PWM değerleri: Kapalı, Düşük, Orta, Yüksek
const int KIYI_PWM[4] = {0, 40, 110, 255};
// Sensör kalibrasyonu (platformdaki Kalibrasyon sekmesinden: a ve b)
float KAL_A = 1.0, KAL_B = 0.0;

float modelAci = 0;           // -90 (kara) … 0 (nötr) … +90 (deniz)
unsigned long sonCanli = 0;
int yerelTekrar = 0;

void servoyaYaz(float aci) {
  // Model açısı -90..+90 → servo 0..180 (90 = nötr)
  servo.write(constrain((int)(aci + 90.5), 0, 180));
}

float olcDeniz() { float v = sensorDeniz.readLightLevel(); return v < 0 ? 0 : v; }
float olcKara()  { float v = sensorKara.readLightLevel();  return v < 0 ? 0 : KAL_A * v + KAL_B; }

float kontrast(float d, float k) { return (d + k) > 0 ? (d - k) / (d + k) : 0; }

void merkezle() { modelAci = 0; servoyaYaz(0); delay(600); }

void deneme(String kod, int aci, int duzey, int tekrar) {
  analogWrite(AY_LED, 255);
  analogWrite(KIYI_LED, KIYI_PWM[constrain(duzey, 0, 3)]);
  merkezle();
  delay(500);                          // ışıkların ve sensörlerin dengelenmesi

  float toplamD = 0, toplamK = 0; long n = 0;
  unsigned long t0 = millis(), t = 0;
  const float sinir = 90.0 - TOLERANS / 3.0;
  while (t < SURE_SINIRI_MS) {
    unsigned long adim = millis();
    float d = olcDeniz(), k = olcKara();
    toplamD += d; toplamK += k; n++;
    float c = kontrast(d, k);
    if (fabs(c) >= OLU_BOLGE) modelAci += KAZANC * c;
    modelAci = constrain(modelAci, -90, 90);
    servoyaYaz(modelAci);
    t = millis() - t0;
    if (millis() - sonCanli > 200) { canliGonder(d, k); sonCanli = millis(); }
    if (fabs(modelAci) >= sinir) break;
    while (millis() - adim < ADIM_MS) {}
  }
  Serial.print(F("DATA,")); Serial.print(kod); Serial.print(',');
  Serial.print(aci); Serial.print(','); Serial.print(duzey); Serial.print(',');
  Serial.print(tekrar); Serial.print(',');
  Serial.print(toplamD / n, 2); Serial.print(','); Serial.print(toplamK / n, 2); Serial.print(',');
  Serial.print((int)round(modelAci)); Serial.print(','); Serial.println(t);
  analogWrite(KIYI_LED, 0);
}

void canliGonder(float d, float k) {
  Serial.print(F("LIVE,")); Serial.print(d, 2); Serial.print(',');
  Serial.print(k, 2); Serial.print(','); Serial.println(modelAci, 0);
}

void setup() {
  Serial.begin(115200);
  Wire.begin();
  pinMode(AY_LED, OUTPUT); pinMode(KIYI_LED, OUTPUT); pinMode(DUGME, INPUT_PULLUP);
  bool okD = sensorDeniz.begin(BH1750::CONTINUOUS_HIGH_RES_MODE);
  bool okK = sensorKara.begin(BH1750::CONTINUOUS_HIGH_RES_MODE);
  servo.attach(SERVO_PIN);
  merkezle();
  analogWrite(AY_LED, 255);
  Serial.println(okD && okK ? F("INFO,Sensorler hazir") : F("INFO,HATA: sensor bulunamadi, baglantilari kontrol edin"));
}

void loop() {
  if (Serial.available()) {
    String satir = Serial.readStringUntil('\n'); satir.trim();
    if (satir.startsWith("S,")) {
      // S,<kod>,<aci>,<duzey>,<tekrar>
      int p1 = satir.indexOf(',', 2), p2 = satir.indexOf(',', p1 + 1), p3 = satir.indexOf(',', p2 + 1);
      String kod = satir.substring(2, p1);
      int aci = satir.substring(p1 + 1, p2).toInt();
      int duzey = satir.substring(p2 + 1, p3).toInt();
      int tekrar = satir.substring(p3 + 1).toInt();
      Serial.print(F("INFO,Deneme basladi ")); Serial.println(kod);
      deneme(kod, aci, duzey, tekrar);
    } else if (satir == "H") {
      merkezle(); Serial.println(F("INFO,Model 0 derece konumunda"));
    }
  }
  // Bilgisayarsız kullanım: düğmeye basınca kontrol koşulunda deneme
  if (digitalRead(DUGME) == LOW) { delay(300); deneme("D1-45", 45, 0, ++yerelTekrar); }
  if (millis() - sonCanli > 200) { canliGonder(olcDeniz(), olcKara()); sonCanli = millis(); }
}
