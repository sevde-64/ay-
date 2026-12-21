/* Caretta LightLab – İstatistik modülü
 * Ortalama, standart sapma, Pearson korelasyonu, doğrusal regresyon,
 * tek yönlü ANOVA ve p-değerleri (harici kütüphane gerektirmez). */
(function (global) {
  'use strict';
  const S = {};

  S.sum = a => a.reduce((s, x) => s + x, 0);
  S.mean = a => (a.length ? S.sum(a) / a.length : NaN);
  S.sd = a => {
    if (a.length < 2) return NaN;
    const m = S.mean(a);
    return Math.sqrt(S.sum(a.map(x => (x - m) ** 2)) / (a.length - 1));
  };
  S.sem = a => S.sd(a) / Math.sqrt(a.length);

  /** Michelson kontrastı: C = (Id - Ik) / (Id + Ik) */
  S.michelson = (iD, iK) => {
    const t = iD + iK;
    return t > 0 ? (iD - iK) / t : 0;
  };

  // ---- Gamma ve düzenlenmiş tamamlanmamış beta fonksiyonu (p-değerleri için) ----
  function lgamma(x) {
    const c = [76.18009172947146, -86.50532032941677, 24.01409824083091,
      -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let y = x, tmp = x + 5.5;
    tmp -= (x + 0.5) * Math.log(tmp);
    let ser = 1.000000000190015;
    for (let j = 0; j < 6; j++) ser += c[j] / ++y;
    return -tmp + Math.log(2.5066282746310005 * ser / x);
  }
  function betacf(a, b, x) {
    const MAXIT = 200, EPS = 3e-14, FPMIN = 1e-300;
    let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    d = 1 / d; let h = d;
    for (let m = 1; m <= MAXIT; m++) {
      const m2 = 2 * m;
      let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d; h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d; const del = d * c; h *= del;
      if (Math.abs(del - 1) < EPS) break;
    }
    return h;
  }
  function ibeta(a, b, x) {
    if (x <= 0) return 0; if (x >= 1) return 1;
    const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
  }
  /** t dağılımı için iki yönlü p-değeri */
  S.pT = (t, df) => ibeta(df / 2, 0.5, df / (df + t * t));
  /** F dağılımı için sağ kuyruk p-değeri */
  S.pF = (F, d1, d2) => (F <= 0 ? 1 : ibeta(d2 / 2, d1 / 2, d2 / (d2 + d1 * F)));

  /** Pearson korelasyonu + doğrusal regresyon */
  S.pearson = (x, y) => {
    const n = Math.min(x.length, y.length);
    if (n < 3) return null;
    const mx = S.mean(x), my = S.mean(y);
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < n; i++) {
      sxy += (x[i] - mx) * (y[i] - my);
      sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2;
    }
    if (sxx === 0 || syy === 0) return { n, r: 0, r2: 0, p: 1, slope: 0, intercept: my };
    const r = Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)));
    const df = n - 2;
    const t = Math.abs(r) >= 1 ? Infinity : r * Math.sqrt(df / (1 - r * r));
    const p = Number.isFinite(t) ? S.pT(t, df) : 0;
    const slope = sxy / sxx;
    return { n, r, r2: r * r, t, df, p, slope, intercept: my - slope * mx };
  };

  /** Tek yönlü ANOVA. groups: sayı dizilerinden oluşan dizi */
  S.anova = groups => {
    const g = groups.filter(a => a.length > 0);
    const k = g.length, N = S.sum(g.map(a => a.length));
    if (k < 2 || N - k < 1) return null;
    const grand = S.mean(g.flat());
    const ssb = S.sum(g.map(a => a.length * (S.mean(a) - grand) ** 2));
    const ssw = S.sum(g.map(a => { const m = S.mean(a); return S.sum(a.map(x => (x - m) ** 2)); }));
    const d1 = k - 1, d2 = N - k;
    const F = ssw === 0 ? (ssb > 0 ? Infinity : 0) : (ssb / d1) / (ssw / d2);
    const p = Number.isFinite(F) ? S.pF(F, d1, d2) : 0;
    return { F, d1, d2, p, eta2: ssb / (ssb + ssw || 1) };
  };

  S.fmtP = p => (p == null || isNaN(p) ? '–' : p < 0.001 ? 'p < 0,001' : 'p = ' + S.fmt(p, 3));
  S.fmt = (v, d = 2) => (v == null || isNaN(v) ? '–' : !isFinite(v) ? '∞' : Number(v).toFixed(d).replace('.', ','));

  /** Tekrarlanabilir rastgele sayı üreteci (mulberry32) */
  S.rng = seed => {
    let a = seed >>> 0;
    const u = () => {
      a = (a + 0x6D2B79F5) >>> 0; let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    u.normal = () => { let x = 0, y = 0; while (!x) x = u(); while (!y) y = u(); return Math.sqrt(-2 * Math.log(x)) * Math.cos(2 * Math.PI * y); };
    return u;
  };

  global.Stats = S;
})(window);
