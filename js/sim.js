/* Caretta LightLab – Fiziksel model ve yönelim algoritması (dijital ikiz)
 * Bu dosyadaki yönelim algoritması, arduino/caretta_yonelim.ino içindeki
 * algoritmanın birebir aynısıdır. Böylece simülasyon ile gerçek düzenek
 * karşılaştırılabilir. Simülasyon çıktıları DENEY VERİSİ DEĞİLDİR; yalnızca
 * hipotezlerin fiziksel öngörüsünü göstermek içindir. */
(function (global) {
  'use strict';
  const LEVELS = ['Kapalı', 'Düşük', 'Orta', 'Yüksek'];

  const DEFAULTS = {
    moonCd: 3.0,         // ay ışığı LED'inin ışık şiddeti (kandela)
    moonDist: 0.5,       // LED – yüzey uzaklığı (m)
    rhoSea: 0.60,        // deniz (yansıtıcı folyo) etkin yansıtma katsayısı
    rhoLand: 0.08,       // kara (mat koyu yüzey) yansıtma katsayısı
    artLux: [0, 1.5, 4, 10], // kara sensörüne ulaşan yapay ışık (lüks): Kapalı/Düşük/Orta/Yüksek
    ambient: 0.05,       // karanlık oda taban aydınlığı (lüks)
    noiseRel: 0.08,      // sensör göreli gürültüsü
    noiseAbs: 0.08,      // sensör mutlak gürültüsü (lüks)
    gain: 6,             // her adımda açı değişimi = gain × C (derece)
    deadband: 0.05,      // |C| bu değerin altındaysa model hareket etmez
    tickMs: 50,          // kontrol döngüsü periyodu
    timeoutMs: 15000,    // en uzun deneme süresi
    setupVar: 0.07,      // denemeler arası düzenek değişkenliği (göreli)
    tolerance: 30        // doğru yönelim toleransı (deniz yönü +90° ± tol)
  };

  /** Ay ışığının yüzeyde oluşturduğu yatay aydınlık (Lambert kosinüs yasası) */
  function moonIlluminance(p, angleDeg) {
    return p.moonCd * Math.sin(angleDeg * Math.PI / 180) / (p.moonDist * p.moonDist);
  }

  /** Gürültüsüz beklenen sensör değerleri */
  function expected(p, angleDeg, levelIdx) {
    const E = moonIlluminance(p, angleDeg);
    const iD = p.rhoSea * E + p.ambient;
    const iK = p.rhoLand * E + p.ambient + p.artLux[levelIdx];
    return { E, iD, iK, C: Stats.michelson(iD, iK) };
  }

  /** Tek bir deneme: Arduino ile aynı adım adım yönelim algoritması */
  function runTrial(p, angleDeg, levelIdx, rng, record) {
    const ex0 = expected(p, angleDeg, levelIdx);
    // denemeden denemeye düzenek farkı (konumlandırma, LED ısınması vb.)
    const sv = p.setupVar == null ? 0.07 : p.setupVar;
    const ex = { iD: Math.max(0, ex0.iD * (1 + sv * rng.normal())), iK: Math.max(0, ex0.iK * (1 + sv * rng.normal())) };
    let heading = 0, t = 0, sumD = 0, sumK = 0, n = 0;
    const trace = [];
    const lim = 90 - p.tolerance / 3;
    while (t < p.timeoutMs) {
      const iD = Math.max(0, ex.iD * (1 + p.noiseRel * rng.normal()) + p.noiseAbs * rng.normal());
      const iK = Math.max(0, ex.iK * (1 + p.noiseRel * rng.normal()) + p.noiseAbs * rng.normal());
      sumD += iD; sumK += iK; n++;
      const C = Stats.michelson(iD, iK);
      if (Math.abs(C) >= p.deadband) heading += p.gain * C;
      heading = Math.max(-90, Math.min(90, heading));
      t += p.tickMs;
      if (record) trace.push({ t, heading, C });
      if (Math.abs(heading) >= lim) break; // bir yöne kararlı biçimde döndü
    }
    const correct = heading >= 90 - p.tolerance;
    return {
      iDeniz: sumD / n, iKara: sumK / n, heading: Math.round(heading),
      sure: t / 1000, timedOut: t >= p.timeoutMs, correct, trace
    };
  }

  /** Örnek (demo) veri seti üretir – açıkça "örnek" olarak işaretlenir */
  function demoDataset(p, angles, reps, seed) {
    const rng = Stats.rng(seed || 2026);
    const rows = [];
    LEVELS.forEach((lv, li) => angles.forEach(a => {
      for (let r = 1; r <= reps; r++) {
        const res = runTrial(p, a, li, rng, false);
        rows.push({
          kod: `D${li + 1}-${a}`, aci: a, duzey: lv, tekrar: r,
          iDeniz: +res.iDeniz.toFixed(2), iKara: +res.iKara.toFixed(2),
          yonelim: res.heading, sure: +res.sure.toFixed(2), kaynak: 'örnek'
        });
      }
    }));
    return rows;
  }

  global.Sim = { LEVELS, DEFAULTS, expected, runTrial, demoDataset, moonIlluminance };
})(window);
