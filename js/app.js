/* Caretta LightLab – Uygulama mantığı */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const F = Stats.fmt;
  const LEVELS = Sim.LEVELS;
  const STD_ANGLES = [30, 45, 60];
  const COLORS = Charts.colors.series;
  const KEY = 'caretta-lightlab-v1';

  // ------------------------------------------------------------ Durum
  let state = { trials: [], calib: { points: [], apply: false }, params: JSON.parse(JSON.stringify(Sim.DEFAULTS)), tol: 30, target: 5 };
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) state = Object.assign(state, s); } catch (e) { /* depolama kapalı */ }
    state.params = Object.assign(JSON.parse(JSON.stringify(Sim.DEFAULTS)), state.params || {});
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* yoksay */ } }
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const kodOf = (aci, duzey) => `D${LEVELS.indexOf(duzey) + 1}-${aci}`;

  // ------------------------------------------------------------ Hesaplama
  function calibFit() {
    const pts = state.calib.points;
    if (pts.length < 2) return null;
    const r = Stats.pearson(pts.map(p => p.b), pts.map(p => p.a));
    if (!r) { // iki nokta için doğrudan doğru
      const [p, q] = pts; const slope = (q.a - p.a) / ((q.b - p.b) || 1);
      return { slope, intercept: p.a - slope * p.b, r2: 1, n: 2 };
    }
    return r;
  }
  function processed() {
    const fit = state.calib.apply ? calibFit() : null;
    return state.trials.map(t => {
      const iK = fit ? Math.max(0, fit.slope * t.iKara + fit.intercept) : t.iKara;
      const C = Stats.michelson(t.iDeniz, iK);
      return Object.assign({}, t, { iKaraK: iK, C, absC: Math.abs(C), lv: LEVELS.indexOf(t.duzey), dogru: t.yonelim >= 90 - state.tol ? 1 : 0 });
    });
  }
  function anglesIn(rows) { return [...new Set(STD_ANGLES.concat(rows.map(r => r.aci)))].sort((a, b) => a - b); }
  function groupBy(rows) {
    const g = {};
    rows.forEach(r => { (g[r.kod] = g[r.kod] || []).push(r); });
    return g;
  }
  function condStats(rows) {
    if (!rows || !rows.length) return null;
    const col = k => rows.map(r => r[k]);
    return {
      n: rows.length, iD: Stats.mean(col('iDeniz')), iDsd: Stats.sd(col('iDeniz')), iK: Stats.mean(col('iKaraK')), iKsd: Stats.sd(col('iKaraK')),
      C: Stats.mean(col('C')), Csd: Stats.sd(col('C')), pct: 100 * Stats.mean(col('dogru')), sure: Stats.mean(col('sure')), suresd: Stats.sd(col('sure')),
      yon: Stats.mean(col('yonelim')), yonsd: Stats.sd(col('yonelim'))
    };
  }
  function analysis() {
    const rows = processed(), byK = groupBy(rows), angles = anglesIn(rows);
    const cond = {}; Object.keys(byK).forEach(k => { cond[k] = condStats(byK[k]); });
    const res = { rows, cond, angles };
    if (rows.length < 3) return res;
    res.as1 = LEVELS.map((lv, li) => ({ lv, a: Stats.anova(angles.map(a => rows.filter(r => r.lv === li && r.aci === a).map(r => r.C))) }));
    res.as1all = Stats.anova(angles.map(a => rows.filter(r => r.aci === a).map(r => r.C)));
    res.as2 = Stats.anova(LEVELS.map((_, li) => rows.filter(r => r.lv === li).map(r => r.dogru)));
    res.as2trend = Stats.pearson(rows.map(r => r.lv), rows.map(r => r.dogru));
    res.lvC = Stats.pearson(rows.map(r => r.lv), rows.map(r => r.C));
    res.as3 = Stats.pearson(rows.map(r => r.C), rows.map(r => r.sure));
    res.as3abs = Stats.pearson(rows.map(r => r.absC), rows.map(r => r.sure));
    res.cDogru = Stats.pearson(rows.map(r => r.C), rows.map(r => r.dogru));
    res.as4 = Stats.anova(LEVELS.map((_, li) => rows.filter(r => r.lv === li).map(r => r.yonelim)));
    res.lvPct = LEVELS.map((_, li) => { const g = rows.filter(r => r.lv === li); return g.length ? 100 * Stats.mean(g.map(r => r.dogru)) : null; });
    return res;
  }
  const sig = p => p != null && p < 0.05;
  const statLine = (o, name) => o ? `${name}: F(${o.d1}, ${o.d2}) = ${F(o.F)}, ${Stats.fmtP(o.p)}, η² = ${F(o.eta2)}` : 'Yetersiz veri';
  const rLine = o => o ? `r = ${F(o.r)}, R² = ${F(o.r2)}, ${Stats.fmtP(o.p)}, n = ${o.n}` : 'Yetersiz veri';

  // ------------------------------------------------------------ Sekmeler
  function showTab(name) {
    document.querySelectorAll('nav.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
    document.querySelectorAll('section.tab').forEach(s => s.classList.toggle('active', s.id === 'tab-' + name));
    if (location.hash !== '#' + name) history.replaceState(null, '', '#' + name);
    renderTab(name);
  }
  function renderTab(name) {
    ({ panel: renderPanel, sim: renderSimStatic, kal: renderCalib, veri: renderData, analiz: renderAnalysis, rapor: renderReport })[name]?.();
  }
  function renderAll() {
    const isDemo = state.trials.some(t => t.kaynak === 'örnek');
    $('pillCount').textContent = state.trials.length + ' ölçüm';
    $('pillDemo').hidden = !isDemo; $('demoBanner').hidden = !isDemo;
    const active = document.querySelector('nav.tabs button.active');
    renderTab(active ? active.dataset.tab : 'panel');
  }

  // ------------------------------------------------------------ Gösterge paneli
  function renderPanel() {
    const A = analysis(), rows = A.rows;
    const nCond = LEVELS.length * A.angles.length;
    const done = Object.values(A.cond).filter(c => c.n >= state.target).length;
    const tiles = [
      ['Toplam ölçüm', rows.length, 'kayıtlı deneme'],
      ['Tamamlanan koşul', `${done}/${nCond}`, `≥ ${state.target} tekrar`],
      ['Ortalama kontrast', rows.length ? F(Stats.mean(rows.map(r => r.C))) : '–', 'Michelson C'],
      ['Doğru yönelim', rows.length ? '%' + F(100 * Stats.mean(rows.map(r => r.dogru)), 0) : '–', 'tüm denemeler'],
      ['Ortalama süre', rows.length ? F(Stats.mean(rows.map(r => r.sure)), 1) + ' sn' : '–', 'yönelim süresi']
    ];
    $('kpis').innerHTML = tiles.map(t => `<div class="card kpi"><div class="lbl">${t[0]}</div><div class="val">${t[1]}</div><div class="sub">${t[2]}</div></div>`).join('');

    const tag = (ok, txt) => `<span class="tag ${ok == null ? 'neutral' : ok ? 'ok' : 'no'}">${txt}</span>`;
    const enough = rows.length >= 8;
    const h1 = enough && A.cDogru ? (A.cDogru.r > 0 && sig(A.cDogru.p) && A.as3abs && A.as3abs.r < 0) : null;
    const h2 = enough && A.lvC && A.as2trend ? (A.lvC.r < 0 && sig(A.lvC.p) && A.as2trend.r < 0 && sig(A.as2trend.p)) : null;
    const as1Sig = A.as1 ? A.as1.filter(x => x.a && sig(x.a.p)).map(x => x.lv) : [];
    $('rqList').innerHTML = !enough ? '<p class="muted">Araştırma sorularının yanıtlanması için en az 8 ölçüm gerekir.</p>' + (rows.length ? '' : '<p>Platformu tanımak için simülasyonla üretilmiş örnek veriyi yükleyebilirsiniz.</p><button class="btn primary" data-demo="1">Örnek veriyle keşfet</button>') : `
      <div class="rq"><div class="q">AS1 · Ay ışığı açısı kontrastı değiştiriyor mu?</div>
        <div class="a">${as1Sig.length ? 'Açının etkisi anlamlı olan ışık düzeyleri: <b>' + as1Sig.join(', ') + '</b>.' : 'Hiçbir ışık düzeyinde açının anlamlı etkisi bulunmadı.'} ${statLine(A.as1all, 'Tüm veriler')}</div></div>
      <div class="rq"><div class="q">AS2 · Yapay ışık arttıkça doğru yönelim nasıl değişiyor?</div>
        <div class="a">${LEVELS.map((l, i) => `${l}: <b>%${F(A.lvPct[i], 0)}</b>`).join(' · ')}<br>${statLine(A.as2, 'ANOVA')}; eğilim ${rLine(A.as2trend)}</div></div>
      <div class="rq"><div class="q">AS3 · Kontrast ile yönelim süresi ilişkili mi?</div>
        <div class="a">C ile süre: ${rLine(A.as3)}<br>|C| ile süre: ${rLine(A.as3abs)}</div></div>
      <div class="rq"><div class="q">AS4 · Işık koşulları yönelim açısını değiştiriyor mu?</div>
        <div class="a">${LEVELS.map((l, li) => { const g = A.rows.filter(r => r.lv === li); return `${l}: <b>${g.length ? F(Stats.mean(g.map(r => r.yonelim)), 0) + '°' : '–'}</b>`; }).join(' · ')}<br>${statLine(A.as4, 'ANOVA')}</div></div>
      <div class="row" style="margin-top:12px"><div><b>H1</b> Kontrast ↑ → doğru yönelim ↑, süre ↓ &nbsp;${tag(h1, h1 == null ? 'Yetersiz veri' : h1 ? 'Destekleniyor' : 'Desteklenmiyor')}</div></div>
      <div class="row" style="margin-top:6px"><div><b>H2</b> Yapay ışık ↑ → kontrast ↓ → doğru yönelim ↓ &nbsp;${tag(h2, h2 == null ? 'Yetersiz veri' : h2 ? 'Destekleniyor' : 'Desteklenmiyor')}</div></div>`;

    $('targetRep').value = state.target;
    let g = '<div class="h"></div>' + LEVELS.map(l => `<div class="h">${l}</div>`).join('');
    A.angles.forEach(a => {
      g += `<div class="h">${a}°</div>`;
      LEVELS.forEach(l => { const k = kodOf(a, l), n = A.cond[k] ? A.cond[k].n : 0;
        g += `<div class="c ${n >= state.target ? 'full' : n ? 'part' : ''}" title="${k}">${k}<br>${n}/${state.target}</div>`; });
    });
    $('condGrid').innerHTML = g;
    if (rows.length) heatPct($('panelHeat'), A); else $('panelHeat').innerHTML = '';
  }
  function heatPct(node, A) {
    Charts.heatmap(node, { rows: A.angles.map(a => a + '° ay açısı'), cols: LEVELS, valueLabel: 'Doğru yönelim', unit: '%', min: 0, max: 100,
      values: A.angles.map(a => LEVELS.map(l => { const c = A.cond[kodOf(a, l)]; return c ? c.pct : null; })) });
  }

  // ------------------------------------------------------------ Simülatör
  const sim = { angle: 45, level: 0, anim: null };
  const P = () => state.params;
  function bindParams() {
    const map = { pMoon: 'moonCd', pDist: 'moonDist', pRhoS: 'rhoSea', pRhoL: 'rhoLand', pGain: 'gain', pDead: 'deadband' };
    Object.entries(map).forEach(([id, k]) => {
      $(id).value = P()[k];
      $(id).addEventListener('change', () => { const v = parseFloat($(id).value); if (!isNaN(v)) { P()[k] = v; save(); renderSimStatic(); } });
    });
    $('pArt').value = P().artLux.join(', ');
    $('pArt').addEventListener('change', () => {
      const v = $('pArt').value.split(/[;,\s]+/).map(Number).filter(x => !isNaN(x));
      if (v.length === 4) { P().artLux = v; save(); renderSimStatic(); }
    });
  }
  function drawScene(heading, ex) {
    const s = $('scene'), lv = sim.level, th = sim.angle * Math.PI / 180;
    const mx = 400 + 300 * Math.cos(th), my = 250 - 220 * Math.sin(th);
    const glow = [0, 0.35, 0.65, 1][lv], seaGlint = Math.min(1, ex.iD / 8);
    let stars = ''; const r = Stats.rng(7); for (let i = 0; i < 40; i++) stars += `<circle cx="${(r() * 800).toFixed(0)}" cy="${(r() * 200).toFixed(0)}" r="${(r() * 1.3 + .3).toFixed(1)}" fill="#fff" opacity="${(r() * .6 + .2).toFixed(2)}"/>`;
    s.innerHTML = `
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#040f1e"/><stop offset="1" stop-color="#123a5f"/></linearGradient>
        <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f6fb2"/><stop offset="1" stop-color="#0b2540"/></linearGradient>
        <radialGradient id="lamp"><stop offset="0" stop-color="#ffd27a" stop-opacity="${glow}"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient>
        <radialGradient id="moonG"><stop offset="0" stop-color="#fffbe6" stop-opacity=".55"/><stop offset="1" stop-color="#fffbe6" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="800" height="250" fill="url(#sky)"/>${stars}
      <path d="M100 250 A300 220 0 0 1 700 250" fill="none" stroke="#5b7a99" stroke-dasharray="3 6"/>
      <text x="704" y="244" fill="#9fb6cc" font-size="12">0°</text><text x="392" y="24" fill="#9fb6cc" font-size="12">90°</text>
      <line x1="${mx}" y1="${my}" x2="640" y2="262" stroke="#fff6c8" stroke-opacity=".35" stroke-dasharray="4 5"/>
      <line x1="${mx}" y1="${my}" x2="160" y2="262" stroke="#fff6c8" stroke-opacity=".2" stroke-dasharray="4 5"/>
      <circle cx="${mx}" cy="${my}" r="46" fill="url(#moonG)"/><circle cx="${mx}" cy="${my}" r="17" fill="#f7f3d6"/>
      <text x="${mx}" y="${my - 26}" fill="#f7f3d6" font-size="13" text-anchor="middle" font-weight="600">Ay ${sim.angle}°</text>
      <rect x="0" y="250" width="400" height="80" fill="#2b2118"/><rect x="400" y="250" width="400" height="80" fill="url(#sea)"/>
      <rect x="430" y="254" width="340" height="6" rx="3" fill="#fffbe6" opacity="${(seaGlint * .9).toFixed(2)}"/>
      <rect x="470" y="266" width="260" height="4" rx="2" fill="#fffbe6" opacity="${(seaGlint * .6).toFixed(2)}"/>
      <circle cx="90" cy="190" r="${60 + 90 * glow}" fill="url(#lamp)"/>
      <rect x="86" y="190" width="6" height="60" fill="#6b5a45"/><rect x="74" y="182" width="30" height="10" rx="3" fill="${lv ? '#ffd27a' : '#55606b'}"/>
      <text x="90" y="174" fill="#ffd27a" font-size="12" text-anchor="middle">Yapay ışık: ${LEVELS[lv]}</text>
      <text x="200" y="318" fill="#c9b89c" font-size="14" font-weight="700" text-anchor="middle">KARA (mat koyu yüzey)</text>
      <text x="600" y="318" fill="#cfe6fb" font-size="14" font-weight="700" text-anchor="middle">DENİZ (yansıtıcı yüzey)</text>
      <g transform="translate(400 262) rotate(${heading.toFixed(1)})">
        <ellipse cx="0" cy="4" rx="17" ry="21" fill="#5fb3e6" stroke="#0b2540" stroke-width="2"/>
        <circle cx="0" cy="-21" r="7" fill="#5fb3e6" stroke="#0b2540" stroke-width="2"/>
        <path d="M-15 -6 l-10 -8 M15 -6 l10 -8 M-13 16 l-8 8 M13 16 l8 8" stroke="#5fb3e6" stroke-width="5" stroke-linecap="round"/>
        <path d="M0 -34 v-22 M-6 -50 L0 -58 L6 -50" stroke="#f2a600" stroke-width="3" fill="none"/>
      </g>
      <rect x="330" y="290" width="140" height="22" rx="11" fill="#0b2540" opacity=".85"/>
      <text x="400" y="305" fill="#fff" font-size="12.5" text-anchor="middle">Model açısı: ${heading >= 0 ? '+' : ''}${heading.toFixed(0)}°</text>`;
  }
  function renderSimStatic() {
    const ex = Sim.expected(P(), sim.angle, sim.level);
    $('simAngleV').textContent = sim.angle + '°';
    $('mE').textContent = F(ex.E) + ' lx'; $('mD').textContent = F(ex.iD) + ' lx'; $('mK').textContent = F(ex.iK) + ' lx';
    $('mC').textContent = F(ex.C, 3); $('mC').style.color = ex.C >= 0 ? 'var(--ok)' : 'var(--bad)';
    if (!sim.anim) drawScene(0, ex);
    if (!$('simTrace').innerHTML) traceChart([]);
  }
  function traceChart(pts) {
    Charts.line($('simTrace'), { xLabel: 'Süre (sn)', yLabel: 'Yönelim açısı (°)', yMin: -90, yMax: 90,
      bands: [{ from: 90 - state.tol, to: 90, color: '#0a8a3a' }],
      series: [{ name: 'Model', color: COLORS[0], points: pts }] });
  }
  function runSimTrial() {
    if (sim.anim) cancelAnimationFrame(sim.anim);
    const p = Object.assign({}, P(), { tolerance: state.tol });
    const res = Sim.runTrial(p, sim.angle, sim.level, Stats.rng(Date.now() % 1e9), true);
    const ex = Sim.expected(P(), sim.angle, sim.level);
    const speed = res.sure > 6 ? 3 : 1, t0 = performance.now();
    $('simRun').disabled = true;
    const step = now => {
      const t = (now - t0) * speed;
      const idx = Math.max(0, Math.min(res.trace.length - 1, Math.floor(t / p.tickMs)));
      drawScene(res.trace[idx].heading, ex);
      if (idx % 4 === 0 || idx === res.trace.length - 1) traceChart(res.trace.slice(0, idx + 1).map(q => ({ x: q.t / 1000, y: q.heading })));
      $('simStatus').innerHTML = `Simülasyon sürüyor${speed > 1 ? ' (3× hız)' : ''}… t = ${F(res.trace[idx].t / 1000, 1)} sn`;
      if (idx < res.trace.length - 1) sim.anim = requestAnimationFrame(step);
      else {
        sim.anim = null; $('simRun').disabled = false;
        $('simStatus').innerHTML = `Sonuç: model <b>${res.heading}°</b> yönelimle ${res.timedOut ? 'süre sınırına (15 sn) ulaştı' : F(res.sure, 2) + ' sn içinde karar verdi'} → ` +
          (res.correct ? '<span class="tag ok">Doğru yönelim (deniz)</span>' : '<span class="tag no">Yanlış / kararsız yönelim</span>');
      }
    };
    sim.anim = requestAnimationFrame(step);
  }
  function runSimMatrix() {
    const p = Object.assign({}, P(), { tolerance: state.tol }), rng = Stats.rng(42);
    const series = STD_ANGLES.map((a, i) => ({ name: a + '° ay açısı', color: COLORS[i], values: LEVELS.map((_, li) => {
      let ok = 0; for (let k = 0; k < 50; k++) ok += Sim.runTrial(p, a, li, rng, false).correct ? 1 : 0; return ok * 2; }) }));
    $('simMatrixCard').hidden = false;
    Charts.bars($('simMatrixChart'), { categories: LEVELS, series, yLabel: 'Doğru yönelim (%)', yMin: 0, yMax: 100, dec: 0, tickDec: 0, unit: '%', valueLabel: 'Simüle doğru yönelim', xLabel: 'Yapay kara aydınlatması düzeyi' });
  }

  // ------------------------------------------------------------ Kalibrasyon
  function renderCalib() {
    const pts = state.calib.points, fit = calibFit();
    $('calApply').checked = !!state.calib.apply;
    $('calTable').innerHTML = '<tr><th>#</th><th class="num">Deniz sensörü</th><th class="num">Kara sensörü</th><th class="num">Fark (%)</th><th></th></tr>' +
      (pts.length ? pts.map((p, i) => `<tr><td>${i + 1}</td><td class="num">${F(p.a)}</td><td class="num">${F(p.b)}</td><td class="num">${F(100 * (p.b - p.a) / (p.a || 1), 1)}</td><td><button class="btn sm danger" data-cdel="${i}">Sil</button></td></tr>`).join('')
        : '<tr><td colspan="5" class="muted">Henüz referans okuma yok.</td></tr>');
    $('calResult').innerHTML = fit ? `<div class="meter"><span>Eğim a</span><b>${F(fit.slope, 3)}</b></div><div class="meter"><span>Sabit b</span><b>${F(fit.intercept, 3)}</b></div><div class="meter"><span>R²</span><b>${F(fit.r2, 4)}</b></div>
      <span class="tag ${fit.r2 >= 0.98 ? 'ok' : 'warn'}">${fit.r2 >= 0.98 ? 'Kalibrasyon güvenilir' : 'R² düşük: ölçümleri tekrarlayın'}</span>` : '<p class="muted small">En az 2 referans okuma gerekir.</p>';
    if (pts.length) Charts.scatter($('calChart'), { points: pts.map(p => ({ x: p.b, y: p.a, tip: `Kara: ${F(p.b)} lx<br>Deniz: ${F(p.a)} lx` })), fit,
      xLabel: 'Kara sensörü ham okuma (lüks)', yLabel: 'Deniz sensörü (lüks)', xMin: 0, yMin: 0, note: fit ? `a = ${F(fit.slope, 3)}, R² = ${F(fit.r2, 4)}` : '' });
    else $('calChart').innerHTML = '<p class="muted">Referans okuma eklendiğinde grafik burada görünür.</p>';
  }

  // ------------------------------------------------------------ Veri
  function nextRep(kod) { return state.trials.filter(t => t.kod === kod).reduce((m, t) => Math.max(m, t.tekrar), 0) + 1; }
  function updateForm() {
    const kod = kodOf(+$('fAci').value, $('fDuzey').value);
    $('fKod').value = kod; $('fTekrar').value = nextRep(kod);
    const d = parseFloat($('fD').value), k = parseFloat($('fK').value), y = parseFloat($('fY').value);
    $('fPreview').innerHTML = !isNaN(d) && !isNaN(k) ? `Hesaplanan kontrast C = <b>${F(Stats.michelson(d, k), 3)}</b>${!isNaN(y) ? ' · ' + (y >= 90 - state.tol ? '<span class="tag ok">doğru yönelim</span>' : '<span class="tag no">yanlış yönelim</span>') : ''}` : '';
  }
  function addTrial(t) { state.trials.push(Object.assign({ id: uid(), tarih: new Date().toISOString() }, t)); save(); renderAll(); }
  function renderData() {
    updateForm();
    const rows = processed(), codes = [...new Set(rows.map(r => r.kod))].sort();
    const cur = $('tFilter').value;
    $('tFilter').innerHTML = '<option value="">Tüm koşullar</option>' + codes.map(c => `<option ${c === cur ? 'selected' : ''}>${c}</option>`).join('');
    const list = rows.filter(r => !$('tFilter').value || r.kod === $('tFilter').value);
    $('trialTable').innerHTML = '<tr><th>Kod</th><th class="num">Açı</th><th>Yapay ışık</th><th class="num">Tekrar</th><th class="num">I deniz</th><th class="num">I kara</th><th class="num">C</th><th class="num">Yönelim</th><th class="num">Süre (sn)</th><th>Sonuç</th><th>Kaynak</th><th></th></tr>' +
      (list.length ? list.map(r => `<tr><td><b>${r.kod}</b></td><td class="num">${r.aci}°</td><td>${r.duzey}</td><td class="num">${r.tekrar}</td><td class="num">${F(r.iDeniz)}</td><td class="num">${F(r.iKaraK)}</td>
        <td class="num">${F(r.C, 3)}</td><td class="num">${r.yonelim}°</td><td class="num">${F(r.sure)}</td><td>${r.dogru ? '<span class="tag ok">Doğru</span>' : '<span class="tag no">Yanlış</span>'}</td>
        <td><span class="tag neutral">${r.kaynak || 'manuel'}</span></td><td><button class="btn sm danger" data-del="${r.id}">Sil</button></td></tr>`).join('')
        : '<tr><td colspan="12" class="muted">Kayıt yok. Formu kullanın, CSV içe aktarın veya Arduino bağlayın.</td></tr>');
  }
  const CSV_COLS = ['kod', 'aci', 'duzey', 'tekrar', 'iDeniz', 'iKara', 'yonelim', 'sure', 'kaynak'];
  function download(name, text, type) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: type || 'text/csv;charset=utf-8' }));
    a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function toCSV() { return [CSV_COLS.join(';')].concat(state.trials.map(t => CSV_COLS.map(c => String(t[c] ?? '').replace('.', ',')).join(';'))).join('\n'); }
  function parseCSV(text) {
    const lines = text.replace(/^\ufeff/, '').split(/\r?\n/).filter(l => l.trim());
    const sep = lines[0].includes(';') ? ';' : ',';
    const head = lines[0].split(sep).map(h => h.trim());
    const required = ['aci', 'duzey', 'tekrar', 'iDeniz', 'iKara', 'yonelim', 'sure'];
    const missing = required.filter(h => !head.includes(h));
    if (missing.length) throw new Error('Eksik sütunlar: ' + missing.join(', '));
    const num = v => parseFloat(String(v).replace(',', '.'));
    const valid = [];
    let rejected = 0;
    lines.slice(1).forEach(l => {
      const c = l.split(sep), o = {}; head.forEach((h, i) => { o[h] = (c[i] || '').trim(); });
      let duzey = o.duzey; if (/^\d$/.test(duzey)) duzey = LEVELS[+duzey];
      const t = { aci: num(o.aci), duzey, tekrar: num(o.tekrar) || 1, iDeniz: num(o.iDeniz), iKara: num(o.iKara), yonelim: num(o.yonelim), sure: num(o.sure), kaynak: o.kaynak || 'csv' };
      t.kod = o.kod || kodOf(t.aci, t.duzey);
      if (LEVELS.includes(t.duzey) && [t.aci, t.tekrar, t.iDeniz, t.iKara, t.yonelim, t.sure].every(v => Number.isFinite(v)) &&
          STD_ANGLES.includes(t.aci) && t.tekrar >= 1 && t.iDeniz >= 0 && t.iKara >= 0 && t.yonelim >= -90 && t.yonelim <= 90 && t.sure >= 0) {
        valid.push(t);
      } else {
        rejected++;
      }
    });
    if (rejected) toast(rejected + ' geçersiz satır atlandı.');
    return valid;
  }

  // ------------------------------------------------------------ Analiz
  function tableHTML(head, rows) {
    return `<table class="data"><tr>${head.map((h, i) => `<th class="${i ? 'num' : ''}">${h}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map((c, i) => `<td class="${i ? 'num' : ''}">${c}</td>`).join('')}</tr>`).join('')}</table>`;
  }
  function chartCard(id, title, cap) {
    return `<div class="card chart-card"><div class="hd"><h3>${title}</h3><button class="btn sm" data-tv="${id}">Tablo</button><button class="btn sm" data-png="${id}">PNG</button></div>
      <div id="${id}"></div><div id="${id}-tv" hidden></div><p class="cap">${cap}</p></div>`;
  }
  function renderAnalysis() {
    const A = analysis(), rows = A.rows;
    $('tol').value = state.tol;
    if (rows.length < 3) {
      $('statCards').innerHTML = ''; $('chartGrid').innerHTML = '<div class="card"><p class="muted">Analiz için en az 3 ölçüm gerekir. Veri Toplama sekmesinden ölçüm ekleyin.</p></div>'; return;
    }
    $('statCards').innerHTML = `
      <div class="card"><h3>Koşullar arası farklar (tek yönlü ANOVA)</h3>
        <p class="small">${A.as1.map(x => `Ay açısının C'ye etkisi – <b>${x.lv}</b>: ${x.a ? `F = ${F(x.a.F)}, ${Stats.fmtP(x.a.p)} ${sig(x.a.p) ? '<span class="tag ok">anlamlı</span>' : '<span class="tag neutral">anlamsız</span>'}` : 'yetersiz veri'}`).join('<br>')}</p>
        <p class="small">${statLine(A.as2, 'Yapay ışık düzeyinin doğru yönelime etkisi')}<br>${statLine(A.as4, 'Yapay ışık düzeyinin yönelim açısına etkisi')}</p></div>
      <div class="card"><h3>İlişkiler (Pearson korelasyonu)</h3>
        <p class="small">Yapay ışık düzeyi – kontrast: ${rLine(A.lvC)}<br>Kontrast – doğru yönelim: ${rLine(A.cDogru)}<br>Kontrast – süre: ${rLine(A.as3)}<br>|Kontrast| – süre: ${rLine(A.as3abs)}</p>
        <p class="small muted">Not: Model kara yönüne de hızla dönebildiği için süreyi kontrastın işareti değil büyüklüğü (|C|) belirler.</p></div>`;
    const ser = key => A.angles.map((a, i) => ({ name: a + '°', color: COLORS[i % 4],
      values: LEVELS.map(l => { const c = A.cond[kodOf(a, l)]; return c ? c[key] : null; }),
      errors: LEVELS.map(l => { const c = A.cond[kodOf(a, l)]; return c && key + 'sd' in c ? c[key + 'sd'] : null; }),
      n: LEVELS.map(l => { const c = A.cond[kodOf(a, l)]; return c ? c.n : 0; }) }));
    $('chartGrid').innerHTML =
      chartCard('ch1', 'Şekil 1. Işık koşullarına göre deniz-kara kontrastı', 'Ortalama Michelson kontrastı ± SS. Sıfırın altı, kara yönünün denizden parlak olduğunu gösterir.') +
      chartCard('ch2', 'Şekil 2. Işık koşullarına göre doğru yönelim oranı', 'Her koşulda deniz yönüne doğru yönelen denemelerin yüzdesi.') +
      chartCard('ch3', 'Şekil 3. Işık koşullarına göre ortalama yönelim süresi', 'Ortalama süre ± SS (saniye). 15 sn, kararsız kalınan denemelerin süre sınırıdır.') +
      chartCard('ch4', 'Şekil 4. Işık koşullarına göre ortalama yönelim açısı', '+90° deniz, −90° kara yönüdür. Ortalama ± SS.') +
      chartCard('ch5', 'Şekil 5. Kontrast ile yönelim süresi ilişkisi', 'Her nokta bir denemedir. Kesikli çizgi doğrusal regresyon doğrusudur.') +
      chartCard('ch6', 'Şekil 6. Koşul ortalamalarında kontrast ile doğru yönelim ilişkisi', 'Her nokta bir deney kodudur (ör. D2-45).') +
      chartCard('ch7', 'Şekil 7. Ay açısı × yapay ışık ısı haritası', 'Hücre değeri doğru yönelim yüzdesidir.');
    const base = { categories: LEVELS, xLabel: 'Yapay kara aydınlatması düzeyi' };
    const tvRows = key => A.angles.flatMap(a => LEVELS.map(l => { const c = A.cond[kodOf(a, l)]; return [kodOf(a, l), c ? F(c[key], 2) : '–', c && c[key + 'sd'] != null ? F(c[key + 'sd'], 2) : '–', c ? c.n : 0]; }));
    Charts.bars($('ch1'), Object.assign({}, base, { series: ser('C'), yLabel: 'Kontrast C', dec: 3, valueLabel: 'Ort. C' }));
    $('ch1-tv').innerHTML = tableHTML(['Kod', 'Ort. C', 'SS', 'n'], tvRows('C'));
    Charts.bars($('ch2'), Object.assign({}, base, { series: ser('pct').map(s => Object.assign(s, { errors: null })), yLabel: 'Doğru yönelim (%)', yMin: 0, yMax: 100, dec: 0, tickDec: 0, unit: '%', valueLabel: 'Doğru yönelim' }));
    $('ch2-tv').innerHTML = tableHTML(['Kod', 'Doğru (%)', '–', 'n'], tvRows('pct'));
    Charts.bars($('ch3'), Object.assign({}, base, { series: ser('sure'), yLabel: 'Süre (sn)', yMin: 0, valueLabel: 'Ort. süre', unit: ' sn' }));
    $('ch3-tv').innerHTML = tableHTML(['Kod', 'Ort. süre', 'SS', 'n'], tvRows('sure'));
    Charts.bars($('ch4'), Object.assign({}, base, { series: ser('yon'), yLabel: 'Yönelim açısı (°)', yMin: -90, yMax: 90, dec: 0, tickDec: 0, valueLabel: 'Ort. açı', unit: '°' }));
    $('ch4-tv').innerHTML = tableHTML(['Kod', 'Ort. açı', 'SS', 'n'], tvRows('yon'));
    const groups = A.angles.map((a, i) => ({ name: a + '°', color: COLORS[i % 4] }));
    Charts.scatter($('ch5'), { groups, fit: A.as3, xLabel: 'Kontrast C', yLabel: 'Yönelim süresi (sn)', xDec: 1, xMin: -1, xMax: 1, yMin: 0,
      note: A.as3abs ? `|C| – süre: r = ${F(A.as3abs.r)}` : '',
      points: rows.map(r => ({ x: r.C, y: r.sure, group: r.aci + '°', tip: `<b>${r.kod}</b> · tekrar ${r.tekrar}<br>C = ${F(r.C, 3)}<br>Süre: ${F(r.sure)} sn` })) });
    $('ch5-tv').innerHTML = tableHTML(['Kod', 'C', 'Süre (sn)', 'Tekrar'], rows.map(r => [r.kod, F(r.C, 3), F(r.sure), r.tekrar]));
    const cpts = Object.entries(A.cond).map(([k, c]) => ({ k, x: c.C, y: c.pct, a: +k.split('-')[1] }));
    const cfit = Stats.pearson(cpts.map(p => p.x), cpts.map(p => p.y));
    Charts.scatter($('ch6'), { groups, fit: cfit, xLabel: 'Ortalama kontrast C', yLabel: 'Doğru yönelim (%)', xMin: -1, xMax: 1, yMin: 0, yMax: 100, yDec: 0,
      note: cfit ? `r = ${F(cfit.r)}, ${Stats.fmtP(cfit.p)}` : '',
      points: cpts.map(p => ({ x: p.x, y: p.y, group: p.a + '°', tip: `<b>${p.k}</b><br>C = ${F(p.x, 3)}<br>Doğru: %${F(p.y, 0)}` })) });
    $('ch6-tv').innerHTML = tableHTML(['Kod', 'Ort. C', 'Doğru (%)'], cpts.map(p => [p.k, F(p.x, 3), F(p.y, 0)]));
    heatPct($('ch7'), A);
    $('ch7-tv').innerHTML = tableHTML(['Açı'].concat(LEVELS), A.angles.map(a => [a + '°'].concat(LEVELS.map(l => { const c = A.cond[kodOf(a, l)]; return c ? '%' + F(c.pct, 0) : '–'; }))));
  }

  // ------------------------------------------------------------ Rapor
  function table1Rows(A) {
    const out = [];
    LEVELS.forEach((l, li) => A.angles.forEach(a => {
      const k = kodOf(a, l), c = A.cond[k];
      out.push([k, a + '°', l + (li === 0 ? ' (Kontrol)' : ''), c ? c.n : 0,
        c ? `${F(c.iD)} ± ${F(c.iDsd)}` : '–', c ? `${F(c.iK)} ± ${F(c.iKsd)}` : '–',
        c ? `${F(c.C, 3)} ± ${F(c.Csd, 3)}` : '–', c ? F(c.pct, 0) : '–', c ? `${F(c.sure)} ± ${F(c.suresd)}` : '–']);
    }));
    return out;
  }
  const T1_HEAD = ['Deney Kodu', 'Ay Işığı Açısı (°)', 'Yapay Işık Düzeyi', 'n', 'Ort. I_deniz (lüks)', 'Ort. I_kara (lüks)', 'Işık Kontrastı (C)', 'Doğru Yönelim (%)', 'Ort. Süre (sn)'];
  function renderReport() {
    const A = analysis(), rows = table1Rows(A);
    $('table1').innerHTML = `<tr>${T1_HEAD.map(h => `<th>${h}</th>`).join('')}</tr>` + rows.map(r => `<tr>${r.map((c, i) => `<td class="${i > 2 ? 'num' : ''}">${c}</td>`).join('')}</tr>`).join('');
    if (A.rows.length < 8) { $('draftFind').textContent = 'Metin taslağı için en az 8 ölçüm gerekir.'; $('draftSum').textContent = '–'; return; }
    const lvC = LEVELS.map((_, li) => { const g = A.rows.filter(r => r.lv === li); return g.length ? Stats.mean(g.map(r => r.C)) : null; });
    const lvT = LEVELS.map((_, li) => { const g = A.rows.filter(r => r.lv === li); return g.length ? Stats.mean(g.map(r => r.sure)) : null; });
    const dir = (r, pos, neg) => !r ? '' : r.r > 0 ? pos : neg;
    $('draftFind').textContent =
`Toplam ${A.rows.length} deneme, ${Object.keys(A.cond).length} deney koşulunda gerçekleştirilmiştir. Yapay kara aydınlatması kapalıyken ortalama deniz-kara ışık kontrastı C = ${F(lvC[0], 3)} olarak ölçülmüş; düşük, orta ve yüksek aydınlatma düzeylerinde bu değer sırasıyla ${F(lvC[1], 3)}, ${F(lvC[2], 3)} ve ${F(lvC[3], 3)} olmuştur (Şekil 1). Yapay ışık düzeyi ile kontrast arasında ${dir(A.lvC, 'pozitif', 'negatif')} yönde bir ilişki bulunmuştur (${rLine(A.lvC)}).

Doğru yönelim oranı kontrol koşulunda %${F(A.lvPct[0], 0)} iken düşük, orta ve yüksek aydınlatmada sırasıyla %${F(A.lvPct[1], 0)}, %${F(A.lvPct[2], 0)} ve %${F(A.lvPct[3], 0)} olarak hesaplanmıştır (Tablo 1, Şekil 2). Işık düzeyleri arasındaki fark tek yönlü ANOVA ile sınanmıştır: ${statLine(A.as2, 'ANOVA')}.

Ortalama yönelim süresi kontrol koşulunda ${F(lvT[0])} sn, yüksek aydınlatmada ${F(lvT[3])} sn olmuştur (Şekil 3). Kontrastın büyüklüğü (|C|) ile yönelim süresi arasında ${dir(A.as3abs, 'pozitif', 'negatif')} bir korelasyon belirlenmiştir (${rLine(A.as3abs)}; Şekil 5). Koşul ortalamalarında kontrast ile doğru yönelim oranı arasındaki ilişki Şekil 6'da gösterilmiştir.`;
    $('draftSum').textContent =
`Yapay kara aydınlatması kapalıyken modelin doğru yönelim oranı %${F(A.lvPct[0], 0)} iken yüksek aydınlatmada %${F(A.lvPct[3], 0)}'e ${A.lvPct[3] < A.lvPct[0] ? 'düşmüş' : 'değişmiş'}, deniz-kara ışık kontrastı ${F(lvC[0], 2)} değerinden ${F(lvC[3], 2)} değerine ${lvC[3] < lvC[0] ? 'gerilemiştir' : 'değişmiştir'}; kontrast ile doğru yönelim arasında ${rLine(A.cDogru).split(', R²')[0]} düzeyinde ilişki bulunmuştur.`;
  }

  // ------------------------------------------------------------ Bildirim ve onay (tarayıcı diyalogları yerine)
  function toast(msg) {
    let t = $('toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 3200);
  }
  function confirmClick(btn, msg, fn) {
    if (btn.dataset.armed) { delete btn.dataset.armed; btn.textContent = btn.dataset.label; fn(); return; }
    btn.dataset.label = btn.textContent; btn.dataset.armed = '1'; btn.textContent = msg + ' (onay için tekrar tıklayın)';
    setTimeout(() => { if (btn.dataset.armed) { delete btn.dataset.armed; btn.textContent = btn.dataset.label; } }, 4000);
  }

  // ------------------------------------------------------------ Olaylar
  function applyTheme(theme) {
    const dark = theme === 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    $('themeToggle').setAttribute('aria-label', dark ? 'Açık temaya geç' : 'Koyu temaya geç');
    $('themeToggle').title = dark ? 'Açık tema' : 'Koyu tema';
    $('themeIcon').textContent = dark ? '☀' : '◐';
  }
  function bind() {
    const savedTheme = (() => { try { return localStorage.getItem('caretta-theme'); } catch (e) { return null; } })();
    applyTheme(savedTheme === 'dark' ? 'dark' : 'light');
    $('themeToggle').addEventListener('click', () => {
      applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
      try { localStorage.setItem('caretta-theme', document.documentElement.dataset.theme); } catch (e) {}
    });
    document.querySelectorAll('nav.tabs button').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
    document.addEventListener('click', e => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.demo) loadDemo();
      if (t.dataset.png) { const svg = $(t.dataset.png).querySelector('svg'); if (svg) Charts.downloadPNG(svg, 'caretta-' + t.dataset.png); }
      if (t.dataset.tv) { const tv = $(t.dataset.tv + '-tv'); tv.hidden = !tv.hidden; t.textContent = tv.hidden ? 'Tablo' : 'Grafik'; $(t.dataset.tv).hidden = !tv.hidden; }
      if (t.dataset.del) { state.trials = state.trials.filter(x => x.id !== t.dataset.del); save(); renderAll(); }
      if (t.dataset.cdel) { state.calib.points.splice(+t.dataset.cdel, 1); save(); renderCalib(); }
      if (t.dataset.copy) { navigator.clipboard.writeText($(t.dataset.copy).textContent); t.textContent = 'Kopyalandı ✓'; setTimeout(() => (t.textContent = 'Kopyala'), 1500); }
    });
    // simülatör
    $('simAngle').addEventListener('input', e => { sim.angle = +e.target.value; renderSimStatic(); });
    $('simLevel').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
      sim.level = +b.dataset.i; [...$('simLevel').children].forEach(x => x.classList.toggle('on', x === b)); renderSimStatic(); });
    $('simRun').addEventListener('click', runSimTrial);
    $('simMatrix').addEventListener('click', runSimMatrix);
    bindParams();
    // kalibrasyon
    $('calAdd').addEventListener('click', () => { const a = parseFloat($('calA').value), b = parseFloat($('calB').value);
      if (isNaN(a) || isNaN(b)) return toast('İki sensör değerini de girin.');
      state.calib.points.push({ a, b }); $('calA').value = $('calB').value = ''; save(); renderCalib(); });
    $('calApply').addEventListener('change', e => { state.calib.apply = e.target.checked; save(); });
    $('calLive').addEventListener('click', () => { if (live) { $('calA').value = live.iDeniz; $('calB').value = live.iKara; } });
    // veri
    ['fAci', 'fDuzey', 'fD', 'fK', 'fY'].forEach(id => $(id).addEventListener('input', updateForm));
    $('fAdd').addEventListener('click', () => {
      const t = { aci: +$('fAci').value, duzey: $('fDuzey').value, tekrar: +$('fTekrar').value || 1, iDeniz: parseFloat($('fD').value), iKara: parseFloat($('fK').value),
        yonelim: parseFloat($('fY').value), sure: parseFloat($('fS').value), kaynak: 'manuel' };
      if ([t.iDeniz, t.iKara, t.yonelim, t.sure].some(isNaN)) return toast('Lütfen tüm ölçüm alanlarını doldurun.');
      if (t.yonelim < -90 || t.yonelim > 90) return toast('Yönelim açısı −90 ile +90 arasında olmalıdır.');
      if (t.iDeniz < 0 || t.iKara < 0) return toast('Işık sensörü değerleri negatif olamaz.');
      if (t.sure < 0) return toast('Süre negatif olamaz.');
      if (!Number.isInteger(t.tekrar) || t.tekrar < 1) return toast('Tekrar numarası 1 veya daha büyük bir tam sayı olmalıdır.');
      t.kod = kodOf(t.aci, t.duzey); addTrial(t); ['fD', 'fK', 'fY', 'fS'].forEach(id => ($(id).value = '')); updateForm(); $('fD').focus();
    });
    $('tFilter').addEventListener('change', renderData);
    $('csvExport').addEventListener('click', () => download('caretta-olcumler.csv', toCSV()));
    $('csvTemplate').addEventListener('click', () => download('caretta-bos-sablon.csv', CSV_COLS.join(';')));
    $('csvImport').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return;
      try {
        const rows = parseCSV(await f.text()); rows.forEach(r => state.trials.push(Object.assign({ id: uid(), tarih: new Date().toISOString() }, r)));
        save(); renderAll(); toast(rows.length + ' ölçüm içe aktarıldı.');
      } catch (err) { toast(err.message); }
      e.target.value = ''; });
    $('jsonExport').addEventListener('click', () => download('caretta-lightlab-yedek.json', JSON.stringify(state, null, 2), 'application/json'));
    $('jsonImport').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return;
      try {
        const restored = JSON.parse((await f.text()).replace(/^\ufeff/, ''));
        if (!Array.isArray(restored.trials) || typeof restored.calib !== 'object') throw new Error('Caretta yedek dosyası geçerli değil.');
        state = Object.assign(state, restored);
        state.params = Object.assign(JSON.parse(JSON.stringify(Sim.DEFAULTS)), state.params || {});
        state.target = Math.max(1, Math.min(100, +state.target || 5));
        save(); bindParams(); renderAll(); toast('Yedek geri yüklendi.');
      }
      catch (err) { toast('Dosya okunamadı: ' + err.message); } e.target.value = ''; });
    $('demoLoad').addEventListener('click', e => {
      if (!state.trials.length) return loadDemo();
      confirmClick(e.currentTarget, 'Mevcut ölçümlere eklenecek', loadDemo); });
    $('clearAll').addEventListener('click', e => confirmClick(e.currentTarget, 'Tüm ölçümler silinecek', () => { state.trials = []; save(); renderAll(); toast('Tüm ölçümler silindi.'); }));
    $('targetRep').addEventListener('change', e => { state.target = Math.max(1, Math.min(100, +e.target.value || 5)); e.target.value = state.target; save(); renderPanel(); });
    $('tol').addEventListener('change', e => { state.tol = Math.max(5, Math.min(90, +e.target.value || 30)); save(); renderAll(); });
    // rapor
    $('t1Copy').addEventListener('click', async () => {
      const html = `<table border="1" style="border-collapse:collapse;font-family:Times New Roman;font-size:10pt">${$('table1').innerHTML}</table>`;
      try { await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([$('table1').innerText], { type: 'text/plain' }) })]); $('t1Copy').textContent = 'Kopyalandı ✓'; }
      catch (e) { const r = document.createRange(); r.selectNode($('table1')); getSelection().removeAllRanges(); getSelection().addRange(r); document.execCommand('copy'); $('t1Copy').textContent = 'Kopyalandı ✓'; }
      setTimeout(() => ($('t1Copy').textContent = "Word'e kopyala"), 1500);
    });
    $('t1Csv').addEventListener('click', () => { const A = analysis(); download('tablo1.csv', [T1_HEAD.join(';')].concat(table1Rows(A).map(r => r.join(';'))).join('\n')); });
    $('t1Print').addEventListener('click', () => { $('tab-rapor').classList.add('print'); window.print(); $('tab-rapor').classList.remove('print'); });
    // Arduino
    $('serConnect').addEventListener('click', async () => {
      try { if (!ArduinoSerial.connected) await ArduinoSerial.connect(); } catch (e) { log('Hata: ' + e.message); }
    });
    $('serStart').addEventListener('click', () => {
      const aci = +$('fAci').value, li = LEVELS.indexOf($('fDuzey').value), kod = kodOf(aci, $('fDuzey').value);
      ArduinoSerial.send(`S,${kod},${aci},${li},${nextRep(kod)}`).then(() => log(`→ ${kod} denemesi başlatıldı`)).catch(e => log('Hata: ' + e.message));
    });
    ArduinoSerial.onState = on => { $('pillLive').hidden = !on; $('serStart').disabled = !on; $('calLive').disabled = !on;
      $('serConnect').textContent = on ? 'Bağlandı ✓' : 'USB ile bağlan'; log(on ? 'Arduino bağlandı.' : 'Bağlantı kapandı.'); };
    ArduinoSerial.onLine = line => {
      const m = ArduinoSerial.parse(line);
      if (m.type === 'live') { live = m; $('lD').textContent = F(m.iDeniz) + ' lx'; $('lK').textContent = F(m.iKara) + ' lx';
        const c = Stats.michelson(m.iDeniz, m.iKara); $('lC').textContent = F(c, 3); $('lC').style.color = c >= 0 ? 'var(--ok)' : 'var(--bad)'; $('lA').textContent = F(m.aci, 0) + '°'; }
      else if (m.type === 'data') { addTrial({ kod: m.kod, aci: m.aci, duzey: LEVELS[m.duzeyNo], tekrar: m.tekrar, iDeniz: m.iDeniz, iKara: m.iKara, yonelim: m.yonelim, sure: m.sure, kaynak: 'arduino' });
        log(`← ${m.kod} kaydedildi (${m.yonelim}°, ${F(m.sure)} sn)`); }
      else log(m.text);
    };
  }
  let live = null;
  function log(t) { const d = $('serLog'); d.innerHTML = `<div>${t.replace(/</g, '&lt;')}</div>` + d.innerHTML; }
  function loadDemo() {
    const p = Object.assign({}, P(), { tolerance: state.tol });
    Sim.demoDataset(p, STD_ANGLES, 5, 2026).forEach(r => state.trials.push(Object.assign({ id: uid(), tarih: new Date().toISOString() }, r)));
    state.calib.points = [{ a: 0.52, b: 0.49 }, { a: 2.10, b: 2.02 }, { a: 5.05, b: 4.88 }, { a: 10.2, b: 9.81 }, { a: 20.4, b: 19.7 }];
    save(); renderAll();
  }

  // ------------------------------------------------------------ Başlat
  load(); bind();
  if (/[?&]ornek=1/.test(location.search) && !state.trials.length) loadDemo();
  addEventListener('hashchange', () => { const x = location.hash.slice(1); if (document.getElementById('tab-' + x)) showTab(x); });
  const h = location.hash.slice(1);
  showTab(['panel', 'sim', 'kal', 'veri', 'analiz', 'rapor', 'yardim'].includes(h) ? h : 'panel');
  renderAll();
})();
